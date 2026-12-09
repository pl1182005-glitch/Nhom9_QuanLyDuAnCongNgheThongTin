IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261128140000_InitialAppointmentCreate'
)
BEGIN
    CREATE TABLE [OutboxMessages] (
        [Id] uniqueidentifier NOT NULL,
        [MessageId] uniqueidentifier NOT NULL,
        [EventType] nvarchar(150) NOT NULL,
        [EventVersion] nvarchar(16) NOT NULL,
        [CorrelationId] nvarchar(100) NOT NULL,
        [Producer] nvarchar(100) NOT NULL,
        [PayloadJson] nvarchar(max) NOT NULL,
        [OccurredAtUtc] datetime2(7) NOT NULL,
        [CreatedAtUtc] datetime2(7) NOT NULL,
        [ProcessedAtUtc] datetime2(7) NULL,
        [RetryCount] int NOT NULL,
        [NextAttemptAtUtc] datetime2(7) NOT NULL,
        [LastError] nvarchar(1000) NULL,
        CONSTRAINT [PK_OutboxMessages] PRIMARY KEY ([Id])
    );

    CREATE TABLE [ProcessedMessages] (
        [MessageId] uniqueidentifier NOT NULL,
        [ConsumerName] nvarchar(150) NOT NULL,
        [EventType] nvarchar(150) NOT NULL,
        [ProcessedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_ProcessedMessages] PRIMARY KEY ([MessageId], [ConsumerName])
    );

    CREATE TABLE [AppointmentSlots] (
        [Id] uniqueidentifier NOT NULL,
        [ShowroomId] uniqueidentifier NOT NULL,
        [ShowroomCodeSnapshot] nvarchar(40) NOT NULL,
        [ShowroomNameSnapshot] nvarchar(150) NOT NULL,
        [TimeSlot] nvarchar(40) NOT NULL,
        [MaxCapacity] int NOT NULL,
        [DisplayOrder] int NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAtUtc] datetime2(7) NOT NULL,
        [UpdatedAtUtc] datetime2(7) NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_AppointmentSlots] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_AppointmentSlots_MaxCapacity] CHECK ([MaxCapacity] > 0)
    );

    CREATE TABLE [Appointments] (
        [Id] uniqueidentifier NOT NULL,
        [AppointmentCode] nvarchar(40) NOT NULL,
        [CustomerId] uniqueidentifier NOT NULL,
        [CustomerNameSnapshot] nvarchar(150) NOT NULL,
        [CustomerEmailSnapshot] nvarchar(200) NOT NULL,
        [CustomerPhone] nvarchar(30) NOT NULL,
        [ShowroomId] uniqueidentifier NOT NULL,
        [ShowroomCodeSnapshot] nvarchar(40) NOT NULL,
        [ShowroomNameSnapshot] nvarchar(150) NOT NULL,
        [AppointmentSlotId] uniqueidentifier NOT NULL,
        [CarModelId] uniqueidentifier NULL,
        [ModelSlugSnapshot] nvarchar(180) NULL,
        [ModelNameSnapshot] nvarchar(200) NULL,
        [AppointmentType] nvarchar(30) NOT NULL,
        [ScheduledDate] date NOT NULL,
        [TimeSlot] nvarchar(40) NOT NULL,
        [Status] nvarchar(25) NOT NULL,
        [AssignedStaffId] uniqueidentifier NULL,
        [AssignedStaffName] nvarchar(150) NULL,
        [Notes] nvarchar(800) NULL,
        [StaffNotes] nvarchar(800) NULL,
        [CancelReason] nvarchar(400) NULL,
        [IsDeleted] bit NOT NULL,
        [CreatedAtUtc] datetime2(7) NOT NULL,
        [UpdatedAtUtc] datetime2(7) NOT NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_Appointments] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Appointments_AppointmentSlots_AppointmentSlotId]
            FOREIGN KEY ([AppointmentSlotId]) REFERENCES [AppointmentSlots] ([Id]) ON DELETE NO ACTION
    );

    CREATE UNIQUE INDEX [IX_OutboxMessages_MessageId] ON [OutboxMessages] ([MessageId]);
    CREATE INDEX [IX_OutboxMessages_Pending] ON [OutboxMessages] ([ProcessedAtUtc], [NextAttemptAtUtc]);

    CREATE UNIQUE INDEX [UX_AppointmentSlots_Showroom_TimeSlot]
        ON [AppointmentSlots] ([ShowroomId], [TimeSlot]);
    CREATE INDEX [IX_AppointmentSlots_Showroom_Active]
        ON [AppointmentSlots] ([ShowroomId], [IsActive], [DisplayOrder]);

    CREATE UNIQUE INDEX [UX_Appointments_Code] ON [Appointments] ([AppointmentCode]);
    EXEC(N'CREATE INDEX [IX_Appointments_Slot_Date_Status] ON [Appointments] ([AppointmentSlotId], [ScheduledDate], [Status]) WHERE [IsDeleted] = 0');
    EXEC(N'CREATE INDEX [IX_Appointments_Customer_Created] ON [Appointments] ([CustomerId], [CreatedAtUtc] DESC) WHERE [IsDeleted] = 0');
    EXEC(N'CREATE INDEX [IX_Appointments_Showroom_Date] ON [Appointments] ([ShowroomId], [ScheduledDate], [Status]) WHERE [IsDeleted] = 0');
    EXEC(N'CREATE UNIQUE INDEX [UX_Appointments_Customer_Slot_Date_Active] ON [Appointments] ([CustomerId], [AppointmentSlotId], [ScheduledDate]) WHERE [IsDeleted] = 0 AND [Status] IN (''Pending'', ''Confirmed'')');

    -- Seed standard showroom appointment slots across 3 AUTO360 showrooms
    DECLARE @Now datetime2(7) = SYSUTCDATETIME();
    DECLARE @SrHcm uniqueidentifier = '11111111-1111-7111-8111-111111111101';
    DECLARE @SrHn  uniqueidentifier = '11111111-1111-7111-8111-111111111102';
    DECLARE @SrDn  uniqueidentifier = '11111111-1111-7111-8111-111111111103';

    INSERT INTO [AppointmentSlots]
        ([Id], [ShowroomId], [ShowroomCodeSnapshot], [ShowroomNameSnapshot], [TimeSlot], [MaxCapacity], [DisplayOrder], [IsActive], [CreatedAtUtc], [UpdatedAtUtc])
    VALUES
        ('22222222-1111-7111-8111-000000000101', @SrHcm, N'SR-HCM-Q1', N'AUTO360 Flagship Sài Gòn – Quận 1', N'09:00 - 10:30', 3, 1, 1, @Now, NULL),
        ('22222222-1111-7111-8111-000000000102', @SrHcm, N'SR-HCM-Q1', N'AUTO360 Flagship Sài Gòn – Quận 1', N'10:30 - 12:00', 3, 2, 1, @Now, NULL),
        ('22222222-1111-7111-8111-000000000103', @SrHcm, N'SR-HCM-Q1', N'AUTO360 Flagship Sài Gòn – Quận 1', N'14:00 - 15:30', 3, 3, 1, @Now, NULL),
        ('22222222-1111-7111-8111-000000000104', @SrHcm, N'SR-HCM-Q1', N'AUTO360 Flagship Sài Gòn – Quận 1', N'15:30 - 17:00', 3, 4, 1, @Now, NULL),
        ('22222222-1111-7111-8111-000000000105', @SrHcm, N'SR-HCM-Q1', N'AUTO360 Flagship Sài Gòn – Quận 1', N'17:00 - 18:30', 2, 5, 1, @Now, NULL),

        ('22222222-1111-7111-8111-000000000201', @SrHn,  N'SR-HN-TH',  N'AUTO360 Studio Hà Nội – Tây Hồ',    N'09:00 - 10:30', 2, 1, 1, @Now, NULL),
        ('22222222-1111-7111-8111-000000000202', @SrHn,  N'SR-HN-TH',  N'AUTO360 Studio Hà Nội – Tây Hồ',    N'10:30 - 12:00', 2, 2, 1, @Now, NULL),
        ('22222222-1111-7111-8111-000000000203', @SrHn,  N'SR-HN-TH',  N'AUTO360 Studio Hà Nội – Tây Hồ',    N'14:00 - 15:30', 2, 3, 1, @Now, NULL),
        ('22222222-1111-7111-8111-000000000204', @SrHn,  N'SR-HN-TH',  N'AUTO360 Studio Hà Nội – Tây Hồ',    N'15:30 - 17:00', 2, 4, 1, @Now, NULL),

        ('22222222-1111-7111-8111-000000000301', @SrDn,  N'SR-DN-HC',  N'AUTO360 Gallery Đà Nẵng – Hải Châu', N'09:00 - 10:30', 2, 1, 1, @Now, NULL),
        ('22222222-1111-7111-8111-000000000302', @SrDn,  N'SR-DN-HC',  N'AUTO360 Gallery Đà Nẵng – Hải Châu', N'14:00 - 15:30', 2, 2, 1, @Now, NULL),
        ('22222222-1111-7111-8111-000000000303', @SrDn,  N'SR-DN-HC',  N'AUTO360 Gallery Đà Nẵng – Hải Châu', N'15:30 - 17:00', 2, 3, 1, @Now, NULL);

    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261128140000_InitialAppointmentCreate', N'11.0.0-node');
END;
COMMIT;
GO
