import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { useDeliberate } from './DeliberateContext';

export function DeliberateHomeLink() {
  const s = useT();
  if (!useDeliberate().enabled) return null;
  return <p className="dp-home"><Link to="/practice">{s.deliberate.homeLink}</Link></p>;
}
