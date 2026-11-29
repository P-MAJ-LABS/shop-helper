import './styles.css';
import { mountDashboard } from './mount';

const container = document.getElementById('root');
if (!container) throw new Error('Shop Helper: index.html has no #root element to show the dashboard in.');
mountDashboard(container);
