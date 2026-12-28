import { createRoot } from 'react-dom/client';
import { AnimalWalkLab } from '@/components/animalwalk/AnimalWalkLab';
const el = document.createElement('div'); document.body.appendChild(el); document.body.style.margin = '0'; createRoot(el).render(<AnimalWalkLab />);
