import '@fontsource/baloo-2/500.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/jetbrains-mono/400.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { fetchWeather } from './core/weather';
import { setupPwa } from './pwa';

setupPwa();
void fetchWeather();
window.setInterval(() => void fetchWeather(), 15 * 60_000);

// Không bọc StrictMode: <Html> của drei tạo root riêng và sẽ cảnh báo khi effect bị chạy hai lần.
createRoot(document.getElementById('root')!).render(<App />);
