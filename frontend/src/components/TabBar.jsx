import React, { useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Briefcase, CheckCircle2, Bell, Settings } from "lucide-react";
import { useI18n } from "../lib/i18n";

export default function TabBar({ urgentCount }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const path = location.pathname;
  const navRef = useRef(null);
  const itemRefs = useRef([]);
  const [pillStyle, setPillStyle] = useState({ left: 0, width: 0, ready: false });

  const tab = new URLSearchParams(location.search).get("tab");

  const tabs = [
    { to: "/",             icon: Briefcase,    key: "home",    labelKey: "nav_home",    on: !tab },
    { to: "/?tab=applied", icon: CheckCircle2, key: "applied", labelKey: "nav_applied", on: tab === "applied" },
    { to: "/?tab=notices", icon: Bell,         key: "notices", labelKey: "nav_notices", on: tab === "notices" },
    { to: "/admin/login",  icon: Settings,     key: "admin",   labelKey: "nav_admin",   on: false },
  ];

  const activeIdx = tabs.findIndex((item) => item.on);

  useLayoutEffect(() => {
    if (path.startsWith("/admin")) return;

    const measure = () => {
      if (activeIdx < 0) {
        setPillStyle((prev) => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      const activeEl = itemRefs.current[activeIdx];
      if (!activeEl) return;
      setPillStyle({
        left: activeEl.offsetLeft,
        width: activeEl.offsetWidth,
        ready: true,
      });
    };

    measure();

    let ro = null;
    if (typeof ResizeObserver !== "undefined" && navRef.current) {
      ro = new ResizeObserver(measure);
      ro.observe(navRef.current);
    }
    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [activeIdx, lang, path]);

  // Hide tab bar on admin screens
  if (path.startsWith("/admin")) return null;

  return (
    <nav ref={navRef} className="tab-bar" role="navigation" aria-label="Main navigation">
      {/* Sliding liquid-glass capsule (mobile-only via CSS; hidden on desktop >=768px) */}
      <span
        aria-hidden="true"
        className="tab-glass-pill"
        style={{
          transform: `translate3d(${pillStyle.left}px, 0, 0)`,
          width: pillStyle.width ? `${pillStyle.width}px` : undefined,
          opacity: pillStyle.ready ? 1 : 0,
        }}
      />

      {tabs.map(({ to, icon: Icon, key, labelKey, on }, idx) => (
        <button
          key={key}
          ref={(el) => { itemRefs.current[idx] = el; }}
          type="button"
          className={"tab-item" + (on ? " active" : "")}
          onClick={() => navigate(to)}
          aria-current={on ? "page" : undefined}
          aria-label={t(labelKey)}
        >
          <div className="tab-icon-wrap">
            <Icon
              size={23}
              strokeWidth={on ? 2.2 : 1.6}
              color={on ? "var(--ios-blue)" : "var(--label-3)"}
            />
          </div>
          <span className="tab-label">{t(labelKey)}</span>
          {key === "home" && urgentCount > 0 && !on && (
            <span className="tab-badge">{urgentCount > 9 ? "9+" : urgentCount}</span>
          )}
        </button>
      ))}
    </nav>
  );
}
