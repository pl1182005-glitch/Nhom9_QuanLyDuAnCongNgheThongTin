using Microsoft.EntityFrameworkCore;

namespace AUTO360.BuildingBlocks.Messaging.Entities;

public sealed class OutboxMessage
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid MessageId { get; set; }
    public required string EventType { get; set; }
    public string EventVersion { get; set; } = "v1";
    public required string CorrelationId { get; set; }
    public required string Producer { get; set; }
    public required string PayloadJson { get; set; }
    public DateTime OccurredAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ProcessedAtUtc { get; set; }
    public int RetryCount { get; set; }
    public DateTime NextAttemptAtUtc { get; set; } = DateTime.UtcNow;
    public string? LastError { get; set; }
}

public sealed class ProcessedMessage
{
    public Guid MessageId { get; set; }
    public required string ConsumerName { get; set; }
    public string EventType { get; set; } = string.Empty;
    public DateTime ProcessedAtUtc { get; set; } = DateTime.UtcNow;
}

public interface IOutboxDbContext
{
    DbSet<OutboxMessage> OutboxMessages { get; }
    DbSet<ProcessedMessage> ProcessedMessages { get; }
    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}

public static class OutboxInboxModelBuilderExtensions
{
    public static void ConfigureOutboxAndInbox(this ModelBuilder builder)
    {
        builder.Entity<OutboxMessage>(b =>
        {
            b.ToTable("OutboxMessages");
            b.HasKey(x => x.Id);
            b.Property(x => x.EventType).HasMaxLength(150).IsRequired();
            b.Property(x => x.EventVersion).HasMaxLength(16).IsRequired();
            b.Property(x => x.CorrelationId).HasMaxLength(100).IsRequired();
            b.Property(x => x.Producer).HasMaxLength(100).IsRequired();
            b.Property(x => x.PayloadJson).IsRequired();
            b.Property(x => x.LastError).HasMaxLength(1000);
            b.HasIndex(x => x.MessageId).IsUnique();
            b.HasIndex(x => new { x.ProcessedAtUtc, x.NextAttemptAtUtc })
                .HasDatabaseName("IX_OutboxMessages_Pending");
        });

        builder.Entity<ProcessedMessage>(b =>
        {
            b.ToTable("ProcessedMessages");
            b.HasKey(x => new { x.MessageId, x.ConsumerName });
            b.Property(x => x.ConsumerName).HasMaxLength(150).IsRequired();
            b.Property(x => x.EventType).HasMaxLength(150).IsRequired();
        });
    }
}
