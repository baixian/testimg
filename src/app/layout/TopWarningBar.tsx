import { ArrowRight, AlertTriangle } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

export function TopWarningBar() {
  const location = useLocation();
  const returnTarget = `${location.pathname}${location.search}${location.hash}`;

  return (
    <div className="sticky top-0 z-20 border-b border-warn/20 bg-warn/10 backdrop-blur">
      <div className="flex items-center justify-between gap-4 px-5 py-3 text-sm md:px-8">
        <div className="flex items-center gap-2 text-ink-text">
          <AlertTriangle size={16} className="text-warn" />
          <span>尚未配置 API Key，无法生成图片</span>
        </div>
        <Link
          to="/settings"
          state={{ from: returnTarget }}
          className="inline-flex items-center gap-1 rounded-full border border-warn/30 bg-warn/15 px-3 py-1.5 text-xs font-medium text-warn transition hover:bg-warn/25"
        >
          前往设置
          <ArrowRight size={14} />
        </Link>
      </div>
    </div>
  );
}
