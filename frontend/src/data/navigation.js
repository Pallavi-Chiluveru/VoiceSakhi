import {
  LayoutDashboard,
  Mic,
  IndianRupee,
  Users,
  Wallet,
  History,
  Boxes,
  AudioWaveform,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', translationKey: 'overview', icon: LayoutDashboard },
  { id: 'voice-assistant', label: 'Voice Assistant', translationKey: 'voice', icon: Mic },
  { id: 'sales', label: 'Sales', translationKey: 'sales', icon: IndianRupee },
  { id: 'sales-analytics', label: 'Sales Analytics', translationKey: 'analytics', icon: LayoutDashboard },
  { id: 'customers', label: 'Customers', translationKey: 'customers', icon: Users },
  { id: 'payments', label: 'Payments', translationKey: 'payments', icon: Wallet },
  { id: 'history', label: 'Transaction History', translationKey: 'history', icon: History },
  { id: 'inventory', label: 'Inventory', translationKey: 'inventory', icon: Boxes },
  { id: 'gemini-live', label: 'AI Business Analyst', translationKey: 'geminiLive', icon: AudioWaveform },
];
