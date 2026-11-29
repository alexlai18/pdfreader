import { useState } from 'react';
import { NavLink, Link } from 'react-router';
import { LogOut, Plus } from 'lucide-react';
import { useAuth } from '../../auth/useAuth';
import styles from './Navigation.module.scss';

export function Navigation() {
  const { user, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link to="/" className={styles.brand} aria-label="Folio library">
          Folio
        </Link>

        <nav className={styles.links}>
          <NavLink to="/" end className={({ isActive }) => (isActive ? styles.active : undefined)}>
            Library
          </NavLink>
        </nav>

        <div className={styles.actions}>
          <Link to="/upload" className={styles.add}>
            <Plus size={18} strokeWidth={2} aria-hidden />
            <span>Add book</span>
          </Link>
          {user && (
            <div className={styles.user}>
              <button
                type="button"
                className={styles.avatar}
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-label="Account"
              >
                {user.displayName.charAt(0).toUpperCase()}
              </button>
              {menuOpen && (
                <div className={styles.menu} role="menu" onMouseLeave={() => setMenuOpen(false)}>
                  <div className={styles.email}>{user.email}</div>
                  <button type="button" role="menuitem" onClick={() => void signOut()}>
                    <LogOut size={16} aria-hidden /> Sign out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
