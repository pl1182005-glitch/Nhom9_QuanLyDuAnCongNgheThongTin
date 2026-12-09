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
    WHERE [MigrationId] = N'20261128140020_InitialNotificationCreate'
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

    CREATE TABLE [NotificationTemplates] (
        [Id] uniqueidentifier NOT NULL,
        [Code] nvarchar(80) NOT NULL,
        [Channel] nvarchar(30) NOT NULL,
        [TitleTemplate] nvarchar(240) NOT NULL,
        [BodyTemplate] nvarchar(1000) NOT NULL,
        [IsActive] bit NOT NULL,
        [UpdatedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_NotificationTemplates] PRIMARY KEY ([Id])
    );

    CREATE TABLE [Notifications] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [Category] nvarchar(40) NOT NULL,
        [Title] nvarchar(240) NOT NULL,
        [Message] nvarchar(1000) NOT NULL,
        [ActionUrl] nvarchar(300) NULL,
        [RelatedEntityId] nvarchar(80) NULL,
        [IsRead] bit NOT NULL,
        [ReadAtUtc] datetime2(7) NULL,
        [CreatedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_Notifications] PRIMARY KEY ([Id])
    );

    CREATE TABLE [DeliveryLogs] (
        [Id] bigint NOT NULL IDENTITY,
        [NotificationId] uniqueidentifier NULL,
        [UserId] uniqueidentifier NOT NULL,
        [Channel] nvarchar(30) NOT NULL,
        [Status] nvarchar(30) NOT NULL,
        [EventType] nvarchar(120) NULL,
        [CorrelationId] nvarchar(100) NULL,
        [ErrorMessage] nvarchar(500) NULL,
        [CreatedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_DeliveryLogs] PRIMARY KEY ([Id])
    );

    CREATE UNIQUE INDEX [IX_OutboxMessages_MessageId] ON [OutboxMessages] ([MessageId]);
    CREATE INDEX [IX_OutboxMessages_Pending] ON [OutboxMessages] ([ProcessedAtUtc], [NextAttemptAtUtc]);

    CREATE UNIQUE INDEX [UX_NotificationTemplates_Code] ON [NotificationTemplates] ([Code]);
    CREATE INDEX [IX_Notifications_User_Created]
        ON [Notifications] ([UserId], [CreatedAtUtc] DESC)
        INCLUDE ([IsRead], [Category]);
    EXEC(N'CREATE INDEX [IX_Notifications_User_Unread] ON [Notifications] ([UserId], [IsRead]) WHERE [IsRead] = 0');
    CREATE INDEX [IX_DeliveryLogs_CreatedAtUtc] ON [DeliveryLogs] ([CreatedAtUtc] DESC);

    DECLARE @Now datetime2(7) = SYSUTCDATETIME();
    INSERT INTO [NotificationTemplates]
        ([Id], [Code], [Channel], [TitleTemplate], [BodyTemplate], [IsActive], [UpdatedAtUtc])
    VALUES
        ('44444444-1111-7111-8111-000000000001', N'USER_WELCOME', N'InApp',
         N'Chào mừng đến với AUTO360 Virtual Car Studio',
         N'Xin chào {{fullName}}, tài khoản thành viên của bạn đã sẵn sàng để lưu cấu hình 3D và đặt lịch lái thử VIP.', 1, @Now),
        ('44444444-1111-7111-8111-000000000002', N'ORDER_CONFIRMED', N'InApp',
         N'Đơn hàng {{orderCode}} đã được xác nhận đặt cọc',
         N'Chúc mừng! Khoản cọc cho đơn hàng {{orderCode}} đã được ghi nhận. Showroom đang chuẩn bị xe cho bạn.', 1, @Now),
        ('44444444-1111-7111-8111-000000000003', N'ORDER_CANCELLED', N'InApp',
         N'Đơn hàng {{orderCode}} đã được hủy',
         N'Đơn hàng {{orderCode}} đã chuyển sang trạng thái Đã hủy ({{reason}}).', 1, @Now),
        ('44444444-1111-7111-8111-000000000004', N'PAYMENT_SUCCEEDED', N'InApp',
         N'Thanh toán thành công {{paymentCode}}',
         N'Giao dịch thanh toán cọc cho đơn hàng {{orderCode}} đã hoàn tất.', 1, @Now),
        ('44444444-1111-7111-8111-000000000005', N'APPOINTMENT_BOOKED', N'InApp',
         N'Đã tiếp nhận lịch hẹn {{appointmentCode}}',
         N'Yêu cầu hẹn {{scheduledDate}} ({{timeSlot}}) tại {{showroomName}} đang chờ chi nhánh xác nhận.', 1, @Now),
        ('44444444-1111-7111-8111-000000000006', N'APPOINTMENT_CONFIRMED', N'InApp',
         N'Lịch lái thử {{appointmentCode}} đã được xác nhận',
         N'Showroom {{showroomName}} đã xác nhận lịch hẹn ngày {{scheduledDate}} ({{timeSlot}}). Hân hạnh đón tiếp quý khách!', 1, @Now);

    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261128140020_InitialNotificationCreate', N'11.0.0-node');
END;
COMMIT;
GO
