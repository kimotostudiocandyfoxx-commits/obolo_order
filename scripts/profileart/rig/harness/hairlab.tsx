import { createRoot } from 'react-dom/client';
import { AnimalHairLab } from '@/components/animal3d/AnimalHairLab';
const el = document.createElement('div'); document.body.appendChild(el); document.body.style.margin = '0'; createRoot(el).render(<AnimalHairLab />);
