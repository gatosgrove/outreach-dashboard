'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  LayoutDashboard, 
  Users, 
  Mail, 
  Send, 
  Settings,
  Zap
} from 'lucide-react';

const navigation = [
  { name: 'Dashboard', href: '/', icon: LayoutDashboard },
  { name: 'Leads', href: '/leads', icon: Users },
  { name: 'Sequences', href: '/sequences', icon: Mail },
  { name: 'Send Queue', href: '/queue', icon: Send },
  { name: 'Settings', href: '/settings', icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();
  
  return (
    <div className="flex flex-col w-64 bg-surface-900 text-white min-h-screen">
      {/* Logo */}
      <div className="flex items-center gap-2 px-6 py-5 border-b border-surface-700">
        <div className="p-2 bg-brand-500 rounded-lg">
          <Zap className="w-5 h-5 text-white" />
        </div>
        <span className="text-lg font-semibold">Outreach</span>
      </div>
      
      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {navigation.map((item) => {
          const isActive = pathname === item.href || 
            (item.href !== '/' && pathname.startsWith(item.href));
          
          return (
            <Link
              key={item.name}
              href={item.href}
              className={`
                flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium
                transition-colors duration-150
                ${isActive 
                  ? 'bg-brand-500 text-white' 
                  : 'text-surface-300 hover:bg-surface-800 hover:text-white'
                }
              `}
            >
              <item.icon className="w-5 h-5" />
              {item.name}
            </Link>
          );
        })}
      </nav>
      
      {/* Footer */}
      <div className="px-4 py-4 border-t border-surface-700">
        <div className="text-xs text-surface-400">
          Gatos Grove Cleaning
        </div>
        <div className="text-xs text-surface-500 mt-1">
          v1.0.0
        </div>
      </div>
    </div>
  );
}


