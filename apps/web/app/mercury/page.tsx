import { MercuryView } from './MercuryView';
import { BrushArrival } from '@/components/moon3d/BrushArrival';

export default function MercuryPage() {
  // the arrival half of the Moon's rocket jump: does nothing unless the Moon handed over (components/moon3d/BrushArrival.tsx)
  return (
    <>
      <BrushArrival planet="mercury" />
      <MercuryView />
    </>
  );
}
