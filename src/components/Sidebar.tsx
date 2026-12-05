"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Home, LayoutTemplate, Lightbulb, Images, Settings, Plug, Layers, BarChart3 } from "lucide-react";
import { ConnectAgentModal } from "./ConnectAgent";

const NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/templates", label: "Templates", icon: LayoutTemplate },
  { href: "/inspiration", label: "Inspiration", icon: Lightbulb },
  { href: "/assets", label: "Assets", icon: Images },
  { href: "/performance", label: "Performance", icon: BarChart3 },
  { href: "/settings", label: "Brand & settings", icon: Settings },
];

export function Sidebar() {
  const path = usePathname();
  const [connect, setConnect] = useState(false);
  return (
    <aside className="sticky top-0 flex h-screen w-[216px] shrink-0 flex-col border-r border-line bg-panel px-3 py-4">
      <Link href="/" className="mb-6 flex items-center gap-2 px-2">
        <span className="flex size-7 items-center justify-center rounded-lg bg-accent text-accent-ink">
          <Layers className="size-4" strokeWidth={2.5} />
        </span>
        <span className="text-[15px] font-semibold tracking-tight">SlideAgent</span>
      </Link>
      <nav className="flex flex-col gap-0.5">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition ${active ? "bg-white/[0.06] text-text" : "text-muted hover:bg-white/[0.03] hover:text-text"}`}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto">
        <button onClick={() => setConnect(true)} className="flex w-full items-center gap-2.5 rounded-lg border border-line-2 bg-panel-2 px-2.5 py-2 text-left text-sm text-muted hover:text-text">
          <Plug className="size-4 text-accent" />
          Connect agent
        </button>
      </div>
      <ConnectAgentModal open={connect} onClose={() => setConnect(false)} />
    </aside>
  );
}
