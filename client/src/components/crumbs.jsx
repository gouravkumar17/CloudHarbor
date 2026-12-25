import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import '../styles/project.css';

// items: [['Projects', '/projects'], ['CipherStudio']]
export function Crumbs({ items }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      {items.map(([name, to], i) =>
        <Fragment key={i}>
          {i > 0 && <span aria-hidden="true">/</span>}
          {to ? <Link to={to}>{name}</Link> : <b aria-current="page">{name}</b>}
        </Fragment>)}
    </nav>
  );
}