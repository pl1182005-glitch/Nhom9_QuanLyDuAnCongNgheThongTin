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
    WHERE [MigrationId] = N'20261127140958_InitialPaymentCreate'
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
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140958_InitialPaymentCreate'
)
BEGIN
    CREATE TABLE [Payments] (
        [Id] uniqueidentifier NOT NULL,
        [PaymentCode] nvarchar(40) NOT NULL,
        [IdempotencyKey] nvarchar(100) NOT NULL,
        [RequestHash] nvarchar(64) NOT NULL,
        [OrderId] uniqueidentifier NOT NULL,
        [OrderCodeSnapshot] nvarchar(40) NOT NULL,
        [CustomerId] uniqueidentifier NOT NULL,
        [Amount] decimal(19,2) NOT NULL,
        [Currency] nvarchar(10) NOT NULL,
        [PaymentMethod] nvarchar(30) NOT NULL,
        [Status] nvarchar(20) NOT NULL,
        [IsSandbox] bit NOT NULL,
        [FailureReason] nvarchar(300) NULL,
        [ProviderTransactionRef] nvarchar(100) NULL,
        [CreatedAtUtc] datetime2(7) NOT NULL,
        [CompletedAtUtc] datetime2(7) NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_Payments] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Payments_AmountPositive] CHECK ([Amount] > 0)
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140958_InitialPaymentCreate'
)
BEGIN
    CREATE TABLE [ProcessedMessages] (
        [MessageId] uniqueidentifier NOT NULL,
        [ConsumerName] nvarchar(150) NOT NULL,
        [EventType] nvarchar(150) NOT NULL,
        [ProcessedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_ProcessedMessages] PRIMARY KEY ([MessageId], [ConsumerName])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140958_InitialPaymentCreate'
)
BEGIN
    CREATE TABLE [Refunds] (
        [Id] uniqueidentifier NOT NULL,
        [RefundCode] nvarchar(40) NOT NULL,
        [PaymentId] uniqueidentifier NOT NULL,
        [Amount] decimal(19,2) NOT NULL,
        [Reason] nvarchar(350) NOT NULL,
        [ProcessedByUserId] uniqueidentifier NOT NULL,
        [ProcessedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_Refunds] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Refunds_AmountPositive] CHECK ([Amount] > 0),
        CONSTRAINT [FK_Refunds_Payments_PaymentId] FOREIGN KEY ([PaymentId]) REFERENCES [Payments] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140958_InitialPaymentCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_OutboxMessages_MessageId] ON [OutboxMessages] ([MessageId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140958_InitialPaymentCreate'
)
BEGIN
    CREATE INDEX [IX_OutboxMessages_Pending] ON [OutboxMessages] ([ProcessedAtUtc], [NextAttemptAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140958_InitialPaymentCreate'
)
BEGIN
    CREATE INDEX [IX_Payments_CustomerId_CreatedAtUtc] ON [Payments] ([CustomerId], [CreatedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140958_InitialPaymentCreate'
)
BEGIN
    CREATE INDEX [IX_Payments_OrderId] ON [Payments] ([OrderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140958_InitialPaymentCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Payments_PaymentCode] ON [Payments] ([PaymentCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140958_InitialPaymentCreate'
)
BEGIN
    CREATE UNIQUE INDEX [UX_Payments_IdempotencyKey] ON [Payments] ([IdempotencyKey]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140958_InitialPaymentCreate'
)
BEGIN
    CREATE INDEX [IX_Refunds_PaymentId] ON [Refunds] ([PaymentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140958_InitialPaymentCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Refunds_RefundCode] ON [Refunds] ([RefundCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140958_InitialPaymentCreate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127140958_InitialPaymentCreate', N'10.0.15');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143902_PaymentReviewHardening'
)
BEGIN
    DROP INDEX [IX_Refunds_PaymentId] ON [Refunds];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143902_PaymentReviewHardening'
)
BEGIN
    DROP INDEX [IX_Payments_OrderId] ON [Payments];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143902_PaymentReviewHardening'
)
BEGIN
    DROP INDEX [UX_Payments_IdempotencyKey] ON [Payments];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143902_PaymentReviewHardening'
)
BEGIN
    ALTER TABLE [Payments] ADD [ShowroomId] uniqueidentifier NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143902_PaymentReviewHardening'
)
BEGIN
    CREATE UNIQUE INDEX [UX_Refunds_PaymentId] ON [Refunds] ([PaymentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143902_PaymentReviewHardening'
)
BEGIN
    CREATE INDEX [IX_Payments_CreatedAtUtc] ON [Payments] ([CreatedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143902_PaymentReviewHardening'
)
BEGIN
    CREATE INDEX [IX_Payments_ShowroomId_CreatedAtUtc] ON [Payments] ([ShowroomId], [CreatedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143902_PaymentReviewHardening'
)
BEGIN
    CREATE UNIQUE INDEX [UX_Payments_CustomerIdempotencyKey] ON [Payments] ([CustomerId], [IdempotencyKey]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143902_PaymentReviewHardening'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UX_Payments_SucceededOrder] ON [Payments] ([OrderId]) WHERE [Status] = ''Succeeded''');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143902_PaymentReviewHardening'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127143902_PaymentReviewHardening', N'10.0.15');
END;

COMMIT;
GO

