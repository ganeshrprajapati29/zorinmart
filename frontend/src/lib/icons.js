import {
  BadgeCheck, BatteryCharging, Bike, Car, ClipboardList, Cog, Container, Gift, Handshake, HardHat, IndianRupee,
  Layers, MapPinned, MessagesSquare, PlugZap, Scale, ShieldCheck, Truck, Zap,
} from 'lucide-react';

/** CMS/admin content stores icon names as strings; this map resolves them safely. */
const ICONS = {
  BadgeCheck, BatteryCharging, Bike, Car, ClipboardList, Cog, Container, Gift, Handshake, HardHat, IndianRupee,
  Layers, MapPinned, MessagesSquare, PlugZap, Scale, ShieldCheck, Truck, Zap,
};

export const iconFor = (name) => ICONS[name] || Layers;
