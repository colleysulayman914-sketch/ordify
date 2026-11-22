import { PageHeader } from '@/components/dashboard/PageHeader';
import { createBusiness } from '@/lib/actions/businesses';

export default function NewBusinessPage() {
  return (
    <div className="admin-shell admin-shell--simple">
      <div className="admin-body">
        <main className="admin-content">
          <PageHeader
            title="Create business"
            crumbs={[{ label: 'New business' }]}
          />
          <div className="admin-main admin-content--narrow">
            <form action={createBusiness} className="admin-panel">
              <div className="admin-panel__head">
                <h2 className="admin-panel__title">Business details</h2>
              </div>
              <div className="admin-panel__body" style={{ display: 'grid', gap: '1rem' }}>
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
                  <p className="admin-muted" style={{ marginTop: '0.35rem', fontSize: '12px' }}>
                    Lowercase letters, numbers, and hyphens only.
                  </p>
                </div>
                <div>
                  <button type="submit" className="btn-primary">Create business</button>
                </div>
              </div>
            </form>
          </div>
        </main>
      </div>
    </div>
  );
}
