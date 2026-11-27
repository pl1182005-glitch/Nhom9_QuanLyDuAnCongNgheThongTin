import { Link } from 'react-router-dom';

export function SiteFooter() {
  return (
    <footer className="border-t border-[#BFC3C9]/14 bg-[#060709] text-[#BFC3C9]">
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-10 px-6 py-14 md:grid-cols-4 lg:px-10">
        <div className="md:col-span-2">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D71920]" />
            <span className="font-display text-sm font-semibold tracking-[0.3em] text-[#F5F5F5] uppercase">
              AUTO360
            </span>
          </div>
          <p className="mt-4 max-w-md text-xs leading-relaxed text-[#727780]">
            AUTO360 – Configure Your Dream Car. Nền tảng Showroom ô tô kỹ thuật số cao cấp và
            Car Configurator 3D PBR thời gian thực vận hành trên kiến trúc Microservices (.NET 10,
            YARP API Gateway, Microsoft SQL Server).
          </p>
          <p className="mt-3 text-[11px] text-[#727780]/80">
            Lưu ý: Giá niêm yết và thông số hiển thị mang tính minh họa phục vụ trải nghiệm cấu hình
            tại đồ án chuyên ngành Công nghệ phần mềm.
          </p>
        </div>

        <div>
          <p className="text-[11px] font-semibold tracking-[0.2em] text-[#F5F5F5] uppercase">
            Khám phá
          </p>
          <ul className="mt-4 space-y-2.5 text-xs">
            <li><Link to="/cars" className="transition hover:text-[#F5F5F5]">Danh mục Dòng xe</Link></li>
            <li><Link to="/configurator/porsche-911-carrera" className="transition hover:text-[#F5F5F5]">Showroom 3D Studio</Link></li>
            <li><Link to="/compare" className="transition hover:text-[#F5F5F5]">So sánh Thông số</Link></li>
            <li><Link to="/garage" className="transition hover:text-[#F5F5F5]">Garage Cá nhân</Link></li>
          </ul>
        </div>

        <div>
          <p className="text-[11px] font-semibold tracking-[0.2em] text-[#F5F5F5] uppercase">
            Thương hiệu nổi bật
          </p>
          <ul className="mt-4 space-y-2.5 text-xs">
            <li><Link to="/cars?brand=porsche" className="transition hover:text-[#F5F5F5]">Porsche</Link></li>
            <li><Link to="/cars?brand=ferrari" className="transition hover:text-[#F5F5F5]">Ferrari</Link></li>
            <li><Link to="/cars?brand=lamborghini" className="transition hover:text-[#F5F5F5]">Lamborghini</Link></li>
            <li><Link to="/cars?brand=vinfast" className="transition hover:text-[#F5F5F5]">VinFast</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#BFC3C9]/10 py-5 text-center text-[11px] tracking-[0.12em] text-[#727780]">
        © 2026 AUTO360 Virtual Car Studio · Microservices Platform
      </div>
    </footer>
  );
}
