import { Bus, TrainFront, Truck, Zap } from 'lucide-react';
import type { VehicleType } from '../types/transit';

interface TransitIconProps {
  type: VehicleType;
  className?: string;
}

export function TransitIcon({ type, className = 'w-4 h-4' }: TransitIconProps) {
  switch (type) {
    case 'ebus':
      return <Zap className={className} aria-hidden="true" />;
    case 'bus':
      return <Bus className={className} aria-hidden="true" />;
    case 'train':
      return <TrainFront className={className} aria-hidden="true" />;
    case 'truck':
      return <Truck className={className} aria-hidden="true" />;
  }
}
