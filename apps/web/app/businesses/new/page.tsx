import Link from 'next/link';
import { createBusiness } from '@/lib/actions/businesses';

export default function NewBusinessPage() {
  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-light)' }}>
      <div className="dashboard-page mx-auto max-w-lg">
        <Link href="/businesses" className="text-sm font-medium text-[var(--primary-pink)]">
          ← Back
        </Link>
        <h1 className="page-title mt-4">Create business</h1>
        <form action={createBusiness} className="card mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="name">Business name</label>
            <input className="input" id="name" name="name" required />
          </div>
          <div>
            <label className="label" htmlFor="slug">Slug</label>
            <input
              className="input"
              id="slug"
              name="slug"
              pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
              placeholder="my-shop"
              required
            />
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Lowercase letters, numbers, and hyphens only.
            </p>
          </div>
          <button type="submit" className="btn-primary btn-block">
            Create business
          </button>
        </form>
      </div>
    </div>
  );
}
