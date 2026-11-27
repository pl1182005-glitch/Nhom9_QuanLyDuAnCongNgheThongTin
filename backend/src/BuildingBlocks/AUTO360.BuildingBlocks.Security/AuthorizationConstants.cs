namespace AUTO360.BuildingBlocks.Security;

public static class CustomClaimTypes
{
    public const string Permission = "perm";
    public const string ShowroomId = "showroom_id";
    public const string FullName = "full_name";
}

public static class RoleNames
{
    public const string SuperAdmin = "SuperAdmin";
    public const string ShowroomManager = "ShowroomManager";
    public const string SalesStaff = "SalesStaff";
    public const string InventoryStaff = "InventoryStaff";
    public const string MarketingStaff = "MarketingStaff";
    public const string Accountant = "Accountant";
    public const string Content3DManager = "Content3DManager";
    public const string Customer = "Customer";

    public static readonly string[] All =
    [
        SuperAdmin, ShowroomManager, SalesStaff, InventoryStaff,
        MarketingStaff, Accountant, Content3DManager, Customer
    ];
}

public static class PermissionCodes
{
    public const string BrandView = "brand.view";
    public const string BrandCreate = "brand.create";
    public const string BrandUpdate = "brand.update";
    public const string BrandDelete = "brand.delete";

    public const string VehicleView = "vehicle.view";
    public const string VehicleCreate = "vehicle.create";
    public const string VehicleUpdate = "vehicle.update";
    public const string VehicleDelete = "vehicle.delete";
    public const string VehiclePublish = "vehicle.publish";

    public const string Asset3DView = "asset3d.view";
    public const string Asset3DUpload = "asset3d.upload";
    public const string Asset3DUpdate = "asset3d.update";
    public const string Asset3DDelete = "asset3d.delete";

    public const string OptionView = "option.view";
    public const string OptionCreate = "option.create";
    public const string OptionUpdate = "option.update";
    public const string OptionDelete = "option.delete";

    public const string InventoryView = "inventory.view";
    public const string InventoryManage = "inventory.manage";

    public const string OrderView = "order.view";
    public const string OrderApprove = "order.approve";
    public const string OrderCancel = "order.cancel";

    public const string PaymentView = "payment.view";
    public const string PaymentConfirm = "payment.confirm";
    public const string PaymentRefund = "payment.refund";

    public const string AppointmentManage = "appointment.manage";
    public const string CustomerManage = "customer.manage";
    public const string ShowroomManage = "showroom.manage";

    public const string CmsManage = "cms.manage";
    public const string ReportView = "report.view";
    public const string ReportExport = "report.export";

    public const string UserManage = "user.manage";
    public const string RoleManage = "role.manage";
    public const string PermissionManage = "permission.manage";

    public const string AuditView = "audit.view";
    public const string SystemManage = "system.manage";
    public const string SystemAllShowrooms = "system.all_showrooms";

    public static readonly (string Code, string Module, string DisplayName)[] All =
    [
        (BrandView, "Brands", "Xem thương hiệu"),
        (BrandCreate, "Brands", "Tạo thương hiệu"),
        (BrandUpdate, "Brands", "Cập nhật thương hiệu"),
        (BrandDelete, "Brands", "Xóa thương hiệu"),
        (VehicleView, "Vehicles", "Xem mẫu xe & phiên bản"),
        (VehicleCreate, "Vehicles", "Tạo mẫu xe & phiên bản"),
        (VehicleUpdate, "Vehicles", "Cập nhật mẫu xe & phiên bản"),
        (VehicleDelete, "Vehicles", "Xóa mẫu xe & phiên bản"),
        (VehiclePublish, "Vehicles", "Xuất bản mẫu xe"),
        (Asset3DView, "Assets3D", "Xem tài nguyên 3D"),
        (Asset3DUpload, "Assets3D", "Tải lên model 3D"),
        (Asset3DUpdate, "Assets3D", "Cấu hình mapping 3D"),
        (Asset3DDelete, "Assets3D", "Xóa tài nguyên 3D"),
        (OptionView, "Configurator", "Xem tùy chọn cấu hình"),
        (OptionCreate, "Configurator", "Tạo tùy chọn cấu hình"),
        (OptionUpdate, "Configurator", "Cập nhật tùy chọn cấu hình"),
        (OptionDelete, "Configurator", "Xóa tùy chọn cấu hình"),
        (InventoryView, "Inventory", "Xem kho xe VIN"),
        (InventoryManage, "Inventory", "Quản lý nhập xuất & giữ xe"),
        (OrderView, "Sales", "Xem báo giá & đơn hàng"),
        (OrderApprove, "Sales", "Duyệt báo giá & tiến độ đơn"),
        (OrderCancel, "Sales", "Hủy báo giá & đơn hàng"),
        (PaymentView, "Payments", "Xem lịch sử thanh toán"),
        (PaymentConfirm, "Payments", "Xác nhận tiền cọc"),
        (PaymentRefund, "Payments", "Xử lý hoàn tiền"),
        (AppointmentManage, "Appointments", "Quản lý lịch hẹn lái thử"),
        (CustomerManage, "CRM", "Quản lý khách hàng CRM"),
        (ShowroomManage, "Showrooms", "Quản lý chi nhánh showroom"),
        (CmsManage, "CMS", "Quản trị nội dung CMS"),
        (ReportView, "Reports", "Xem Dashboard & báo cáo"),
        (ReportExport, "Reports", "Xuất báo cáo Excel/PDF"),
        (UserManage, "RBAC", "Quản lý người dùng"),
        (RoleManage, "RBAC", "Quản lý vai trò động"),
        (PermissionManage, "RBAC", "Quản lý ma trận quyền"),
        (AuditView, "System", "Xem nhật ký kiểm toán"),
        (SystemManage, "System", "Cấu hình tham số hệ thống"),
        (SystemAllShowrooms, "System", "Truy cập liên chi nhánh")
    ];
}
