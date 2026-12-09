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
    WHERE [MigrationId] = N'20261128140010_InitialCmsCreate'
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

    CREATE TABLE [Banners] (
        [Id] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Subtitle] nvarchar(400) NULL,
        [BadgeText] nvarchar(60) NULL,
        [ImageUrl] nvarchar(500) NOT NULL,
        [CtaLabel] nvarchar(80) NULL,
        [CtaUrl] nvarchar(300) NULL,
        [Placement] nvarchar(40) NOT NULL,
        [DisplayOrder] int NOT NULL,
        [IsActive] bit NOT NULL,
        [StartAtUtc] datetime2(7) NULL,
        [EndAtUtc] datetime2(7) NULL,
        [IsDeleted] bit NOT NULL,
        [CreatedAtUtc] datetime2(7) NOT NULL,
        [UpdatedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_Banners] PRIMARY KEY ([Id])
    );

    CREATE TABLE [Articles] (
        [Id] uniqueidentifier NOT NULL,
        [Title] nvarchar(240) NOT NULL,
        [Slug] nvarchar(240) NOT NULL,
        [Category] nvarchar(60) NOT NULL,
        [Summary] nvarchar(600) NOT NULL,
        [ContentHtml] nvarchar(max) NOT NULL,
        [CoverImageUrl] nvarchar(500) NULL,
        [AuthorName] nvarchar(150) NOT NULL,
        [Status] nvarchar(20) NOT NULL,
        [IsFeatured] bit NOT NULL,
        [PublishedAtUtc] datetime2(7) NULL,
        [IsDeleted] bit NOT NULL,
        [CreatedAtUtc] datetime2(7) NOT NULL,
        [UpdatedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_Articles] PRIMARY KEY ([Id])
    );

    CREATE TABLE [Promotions] (
        [Id] uniqueidentifier NOT NULL,
        [Code] nvarchar(40) NOT NULL,
        [Title] nvarchar(220) NOT NULL,
        [Slug] nvarchar(220) NOT NULL,
        [Summary] nvarchar(600) NOT NULL,
        [TermsHtml] nvarchar(max) NULL,
        [DiscountLabel] nvarchar(100) NOT NULL,
        [BannerImageUrl] nvarchar(500) NULL,
        [ApplicableBrandSlug] nvarchar(80) NULL,
        [Status] nvarchar(20) NOT NULL,
        [StartsAtUtc] datetime2(7) NOT NULL,
        [EndsAtUtc] datetime2(7) NOT NULL,
        [IsDeleted] bit NOT NULL,
        [CreatedAtUtc] datetime2(7) NOT NULL,
        [UpdatedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_Promotions] PRIMARY KEY ([Id])
    );

    CREATE TABLE [Pages] (
        [Id] uniqueidentifier NOT NULL,
        [Slug] nvarchar(160) NOT NULL,
        [Title] nvarchar(220) NOT NULL,
        [ContentHtml] nvarchar(max) NOT NULL,
        [SeoDescription] nvarchar(320) NULL,
        [Status] nvarchar(20) NOT NULL,
        [IsDeleted] bit NOT NULL,
        [CreatedAtUtc] datetime2(7) NOT NULL,
        [UpdatedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_Pages] PRIMARY KEY ([Id])
    );

    CREATE TABLE [SystemSettings] (
        [Key] nvarchar(100) NOT NULL,
        [Value] nvarchar(2000) NOT NULL,
        [GroupName] nvarchar(60) NOT NULL,
        [Description] nvarchar(300) NULL,
        [IsPublic] bit NOT NULL,
        [UpdatedBy] nvarchar(150) NULL,
        [UpdatedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_SystemSettings] PRIMARY KEY ([Key])
    );

    CREATE UNIQUE INDEX [IX_OutboxMessages_MessageId] ON [OutboxMessages] ([MessageId]);
    CREATE INDEX [IX_OutboxMessages_Pending] ON [OutboxMessages] ([ProcessedAtUtc], [NextAttemptAtUtc]);

    EXEC(N'CREATE INDEX [IX_Banners_Placement_Order] ON [Banners] ([Placement], [IsActive], [DisplayOrder]) WHERE [IsDeleted] = 0');
    EXEC(N'CREATE UNIQUE INDEX [UX_Articles_Slug] ON [Articles] ([Slug]) WHERE [IsDeleted] = 0');
    EXEC(N'CREATE INDEX [IX_Articles_Status_Published] ON [Articles] ([Status], [PublishedAtUtc] DESC) WHERE [IsDeleted] = 0');
    EXEC(N'CREATE UNIQUE INDEX [UX_Promotions_Code] ON [Promotions] ([Code]) WHERE [IsDeleted] = 0');
    EXEC(N'CREATE UNIQUE INDEX [UX_Promotions_Slug] ON [Promotions] ([Slug]) WHERE [IsDeleted] = 0');
    EXEC(N'CREATE INDEX [IX_Promotions_Status_Dates] ON [Promotions] ([Status], [EndsAtUtc] DESC) WHERE [IsDeleted] = 0');
    EXEC(N'CREATE UNIQUE INDEX [UX_Pages_Slug] ON [Pages] ([Slug]) WHERE [IsDeleted] = 0');

    DECLARE @Now datetime2(7) = SYSUTCDATETIME();
    DECLARE @EndNextYear datetime2(7) = DATEADD(DAY, 180, @Now);

    INSERT INTO [Banners]
        ([Id], [Title], [Subtitle], [BadgeText], [ImageUrl], [CtaLabel], [CtaUrl], [Placement], [DisplayOrder], [IsActive], [StartAtUtc], [EndAtUtc], [IsDeleted], [CreatedAtUtc], [UpdatedAtUtc])
    VALUES
        ('33333333-1111-7111-8111-000000000001',
         N'Porsche 911 Carrera 4S – Studio 3D PBR Độc Quyền',
         N'Tùy biến màu sơn studio, mâm xe và nội thất da Nappa theo thời gian thực ngay trên trình duyệt.',
         N'VIRTUAL STUDIO 3D',
         N'/storage/images/poc-coupe-fallback.svg',
         N'Mở Studio 3D',
         N'/configurator/porsche-911-carrera',
         N'HomeSpotlight', 1, 1, @Now, @EndNextYear, 0, @Now, @Now),
        ('33333333-1111-7111-8111-000000000002',
         N'Đặc quyền Lái thử Riêng tư tại Flagship AUTO360',
         N'Đặt lịch trải nghiệm thực tế cùng chuyên gia tư vấn tại Sài Gòn, Hà Nội và Đà Nẵng.',
         N'VIP TEST DRIVE',
         N'/storage/images/poc-coupe-fallback.svg',
         N'Đặt lịch lái thử',
         N'/test-drive',
         N'HomeSpotlight', 2, 1, @Now, @EndNextYear, 0, @Now, @Now);

    INSERT INTO [Articles]
        ([Id], [Title], [Slug], [Category], [Summary], [ContentHtml], [CoverImageUrl], [AuthorName], [Status], [IsFeatured], [PublishedAtUtc], [IsDeleted], [CreatedAtUtc], [UpdatedAtUtc])
    VALUES
        ('33333333-2222-7111-8111-000000000001',
         N'Porsche 911 Carrera 4S: Tuyệt tác khí động học trong Studio 3D AUTO360',
         N'porsche-911-carrera-4s-studio-3d-auto360',
         N'Review',
         N'Khám phá hệ vật liệu sơn PBR đa lớp từ Đỏ Đua đến Xám Carbon Nhám Satin trên mô hình 911 Carrera 4S.',
         N'<p>Porsche 911 Carrera 4S luôn là chuẩn mực của dòng xe thể thao đường phố. Tại <strong>AUTO360 Virtual Car Studio</strong>, khách hàng có thể xoay 360 độ, mở cửa quan sát khoang lái và so sánh độ phản xạ thực tế giữa lớp phủ bóng gương, ánh kim, ngọc trai và nhám satin.</p><h3>Công nghệ sơn PBR chuẩn Studio</h3><p>Mỗi tùy chọn màu sơn được hiệu chỉnh thông số kim loại, độ nhám và lớp phủ bóng clearcoat riêng biệt, đảm bảo màu sắc trung thực dưới ánh sáng phòng trưng bày ban ngày cũng như ánh đèn nghệ thuật ban đêm.</p>',
         N'/storage/images/poc-coupe-fallback.svg',
         N'Ban Biên Tập AUTO360', N'Published', 1, @Now, 0, @Now, @Now),
        ('33333333-2222-7111-8111-000000000002',
         N'Trải nghiệm đặt cọc trực tuyến minh bạch với cơ chế giữ VIN thời gian thực',
         N'dat-coc-truc-tuyen-giu-vin-thoi-gian-thuc',
         N'Guide',
         N'Tìm hiểu quy trình kiểm tra cấu hình từ máy chủ, giữ số khung VIN độc quyền 30 phút và thanh toán cọc an toàn.',
         N'<p>Khi khách hàng xác nhận cấu hình cá nhân hóa trên AUTO360, hệ thống tự động định giá và kiểm tra xung đột trang bị hoàn toàn phía máy chủ.</p><ul><li>Khóa độc quyền xe sẵn kho theo số VIN tại chi nhánh đã chọn trong 30 phút.</li><li>Hỗ trợ tự động chuyển sang đặt sản xuất theo cấu hình (Made-to-Order) nếu chi nhánh tạm hết xe sẵn.</li><li>Theo dõi toàn bộ trạng thái đơn hàng từ đặt cọc đến bàn giao.</li></ul>',
         N'/storage/images/poc-coupe-fallback.svg',
         N'Chuyên gia Vận hành AUTO360', N'Published', 1, DATEADD(DAY, -2, @Now), 0, @Now, @Now),
        ('33333333-2222-7111-8111-000000000003',
         N'So sánh siêu xe Hybrid và thuần điện hạng sang năm 2026',
         N'so-sanh-sieu-xe-hybrid-va-thuan-dien-2026',
         N'News',
         N'Điểm mặt những biểu tượng hiệu năng mới từ Ferrari, Porsche, Mercedes-AMG đến VinFast trong bộ sưu tập AUTO360.',
         N'<p>Năm 2026 đánh dấu bước chuyển mình mạnh mẽ của phân khúc xe sang với sự cân bằng giữa hiệu suất tức thì của mô-tơ điện và cảm xúc cơ khí truyền thống. Khách hàng có thể sử dụng công cụ <strong>So sánh thông số</strong> của AUTO360 để đối chiếu trực tiếp công suất, mô-men xoắn và giá niêm yết.</p>',
         N'/storage/images/poc-coupe-fallback.svg',
         N'Ban Biên Tập AUTO360', N'Published', 0, DATEADD(DAY, -5, @Now), 0, @Now, @Now);

    INSERT INTO [Promotions]
        ([Id], [Code], [Title], [Slug], [Summary], [TermsHtml], [DiscountLabel], [BannerImageUrl], [ApplicableBrandSlug], [Status], [StartsAtUtc], [EndsAtUtc], [IsDeleted], [CreatedAtUtc], [UpdatedAtUtc])
    VALUES
        ('33333333-3333-7111-8111-000000000001',
         N'AUTO360-CERAMIC2026',
         N'Tặng gói phủ Ceramic Pro 9H & Bảo dưỡng 2 năm khi đặt cọc trực tuyến',
         N'tang-goi-phu-ceramic-pro-khi-dat-coc',
         N'Áp dụng cho khách hàng tạo cấu hình 3D và hoàn tất đặt cọc giữ VIN trực tuyến trên AUTO360.',
         N'<p>Chương trình áp dụng cho tất cả đơn hàng giữ VIN thành công tại 3 chi nhánh Flagship Sài Gòn, Hà Nội và Đà Nẵng. Không có giá trị quy đổi thành tiền mặt.</p>',
         N'Quà tặng trị giá 85 triệu VNĐ',
         N'/storage/images/poc-coupe-fallback.svg',
         NULL, N'Published', DATEADD(DAY, -7, @Now), @EndNextYear, 0, @Now, @Now),
        ('33333333-3333-7111-8111-000000000002',
         N'PORSCHE-STUDIO-VIP',
         N'Đặc quyền gói phụ kiện Sport Chrono cho Porsche 911 đặt cấu hình riêng',
         N'dac-quyen-sport-chrono-porsche-911',
         N'Hỗ trợ tư vấn cá nhân hóa màu sơn PTS cùng chuyên gia Porsche tại AUTO360 Studio.',
         N'<p>Áp dụng cho dòng Porsche 911 Carrera và Carrera 4S đặt hàng trong giai đoạn ưu đãi. Số lượng suất ưu tiên có giới hạn theo từng quý.</p>',
         N'Ưu đãi gói trang bị đến 120 triệu',
         N'/storage/images/poc-coupe-fallback.svg',
         N'porsche', N'Published', DATEADD(DAY, -3, @Now), @EndNextYear, 0, @Now, @Now),
        ('33333333-3333-7111-8111-000000000003',
         N'VIP-TESTDRIVE-LOUNGE',
         N'Trải nghiệm phòng chờ Private Lounge & Lái thử cuối tuần',
         N'trai-nghiem-private-lounge-lai-thu-cuoi-tuan',
         N'Đặt lịch lái thử trực tuyến để nhận suất trải nghiệm 1-kèm-1 cùng chuyên viên sản phẩm.',
         N'<p>Khách hàng vui lòng mang theo GPLX hạng B1/B2 còn hiệu lực khi đến showroom làm thủ tục lái thử.</p>',
         N'Miễn phí trải nghiệm VIP 1-1',
         N'/storage/images/poc-coupe-fallback.svg',
         NULL, N'Published', DATEADD(DAY, -1, @Now), @EndNextYear, 0, @Now, @Now);

    INSERT INTO [Pages]
        ([Id], [Slug], [Title], [ContentHtml], [SeoDescription], [Status], [IsDeleted], [CreatedAtUtc], [UpdatedAtUtc])
    VALUES
        ('33333333-4444-7111-8111-000000000001',
         N'about',
         N'Về AUTO360 – Virtual Car Studio',
         N'<p>AUTO360 là nền tảng showroom ô tô cao cấp đa thương hiệu, kết hợp công nghệ đồ họa 3D PBR thời gian thực với quy trình giữ xe VIN và đặt cọc minh bạch.</p>',
         N'Giới thiệu nền tảng showroom ô tô trực tuyến cao cấp AUTO360.',
         N'Published', 0, @Now, @Now),
        ('33333333-4444-7111-8111-000000000002',
         N'deposit-policy',
         N'Chính sách Đặt cọc & Giữ xe VIN',
         N'<p>Khoản đặt cọc giữ xe VIN được ghi nhận theo mã đơn hàng và có cơ chế đối soát, hoàn cọc minh bạch theo trạng thái đơn hàng.</p>',
         N'Chính sách đặt cọc và giữ xe tại hệ thống showroom AUTO360.',
         N'Published', 0, @Now, @Now);

    INSERT INTO [SystemSettings]
        ([Key], [Value], [GroupName], [Description], [IsPublic], [UpdatedBy], [UpdatedAtUtc])
    VALUES
        (N'site.name', N'AUTO360 Virtual Car Studio', N'General', N'Tên hiển thị hệ thống showroom', 1, N'system-seed', @Now),
        (N'site.slogan', N'Configure Your Dream Car.', N'General', N'Khẩu hiệu thương hiệu', 1, N'system-seed', @Now),
        (N'site.hotline', N'1900 360 911', N'Showroom', N'Đường dây nóng tư vấn VIP', 1, N'system-seed', @Now),
        (N'site.supportEmail', N'concierge@auto360.local', N'Showroom', N'Email hỗ trợ khách hàng', 1, N'system-seed', @Now),
        (N'booking.defaultDurationMinutes', N'90', N'Showroom', N'Thời lượng tiêu chuẩn mỗi khung giờ lái thử (phút)', 1, N'system-seed', @Now),
        (N'order.reservationTtlMinutes', N'30', N'General', N'Thời gian giữ xe VIN mặc định trước khi đặt cọc (phút)', 0, N'system-seed', @Now);

    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261128140010_InitialCmsCreate', N'11.0.0-node');
END;
COMMIT;
GO
