import { NewBusinessForm } from '@/components/businesses/NewBusinessForm';
import { PageHeader } from '@/components/dashboard/PageHeader';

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
            <NewBusinessForm />
          </div>
        </main>
      </div>
    </div>
  );
}
