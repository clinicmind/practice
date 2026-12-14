import { Link } from 'react-router-dom';
import { Illustration } from '../illustrations/Illustration';
import { useT } from '../i18n';

export function NotFound() {
  const s = useT();
  return (
    <div>
      <h1>{s.notFound.heading}</h1>
      <p>{s.notFound.body}</p>
      <p><Link to="/">{s.notFound.home}</Link></p>
      <Illustration name="not-found" className="empty-art" sizes="15rem" />
    </div>
  );
}
