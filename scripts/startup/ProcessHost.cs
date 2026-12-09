using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

public static class Auto360ProcessHost
{
    private const uint QueryJob = 0x0004;
    private const uint QueryProcess = 0x1000;
    private const uint KillOnJobClose = 0x2000;
    private static readonly ConsoleHandler IgnoreInterrupt = delegate { return true; };

    [StructLayout(LayoutKind.Sequential)]
    private struct BasicLimits
    {
        public long ProcessTimeLimit, JobTimeLimit;
        public uint Flags;
        public UIntPtr MinWorkingSet, MaxWorkingSet;
        public uint ActiveProcessLimit;
        public UIntPtr Affinity;
        public uint PriorityClass, SchedulingClass;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct IoCounters
    {
        public ulong ReadOperations, WriteOperations, OtherOperations, ReadBytes, WriteBytes, OtherBytes;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct ExtendedLimits
    {
        public BasicLimits Basic;
        public IoCounters Io;
        public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemory, PeakJobMemory;
    }

    private delegate bool ConsoleHandler(uint eventType);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern SafeFileHandle CreateJobObject(IntPtr attributes, string name);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern SafeFileHandle OpenJobObject(uint access, bool inherit, string name);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool SetInformationJobObject(SafeFileHandle job, int kind, ref ExtendedLimits limits, uint size);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool AssignProcessToJobObject(SafeFileHandle job, IntPtr process);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool IsProcessInJob(SafeFileHandle process, SafeFileHandle job, out bool member);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern SafeFileHandle OpenProcess(uint access, bool inherit, int processId);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern uint GetConsoleProcessList([Out] int[] members, uint length);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool SetConsoleCtrlHandler(ConsoleHandler handler, bool add);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GenerateConsoleCtrlEvent(uint signal, uint group);

    public static SafeFileHandle OwnCurrentProcessAndChildren(string name)
    {
        var job = CreateJobObject(IntPtr.Zero, name);
        var error = Marshal.GetLastWin32Error();
        if (job.IsInvalid || error == 183)
        {
            job.Dispose();
            throw new Win32Exception(error);
        }

        var limits = new ExtendedLimits();
        limits.Basic.Flags = KillOnJobClose;
        using (var self = Process.GetCurrentProcess())
        {
            if (SetInformationJobObject(job, 9, ref limits, (uint)Marshal.SizeOf(limits))
                && AssignProcessToJobObject(job, self.Handle))
                return job;
        }

        error = Marshal.GetLastWin32Error();
        job.Dispose();
        throw new Win32Exception(error);
    }

    public static bool Contains(string name, int processId)
    {
        using (var job = OpenJobObject(QueryJob, false, name))
            return !job.IsInvalid && Contains(job, processId);
    }

    private static bool Contains(SafeFileHandle job, int processId)
    {
        using (var process = OpenProcess(QueryProcess, false, processId))
        {
            bool member;
            return !process.IsInvalid && IsProcessInJob(process, job, out member) && member;
        }
    }

    public static bool TryGracefulStop(SafeFileHandle job)
    {
        // Ctrl+C is broadcast only after proving the console is private to this job.
        var members = new int[32];
        uint count = GetConsoleProcessList(members, (uint)members.Length);
        if (count < 2 || count > members.Length) return false;
        for (int i = 0; i < count; i++)
            if (!Contains(job, members[i])) return false;

        return SetConsoleCtrlHandler(IgnoreInterrupt, true) && GenerateConsoleCtrlEvent(0, 0);
    }
}
