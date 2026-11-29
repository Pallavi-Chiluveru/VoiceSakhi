import {
  LayoutDashboard,
  Mic,
  IndianRupee,
  Users,
  Wallet,
  History,
  Boxes,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'voice-assistant', label: 'Voice Assistant', icon: Mic },
  { id: 'sales', label: 'Sales', icon: IndianRupee },
  { id: 'sales-analytics', label: 'Sales Analytics', icon: LayoutDashboard },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'payments', label: 'Payments', icon: Wallet },
  { id: 'history', label: 'Transaction History', icon: History },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
];
