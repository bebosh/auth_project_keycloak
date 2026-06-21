import { redirect } from 'next/navigation';

/** Admin root — reindirizza a /admin/users. */
export default function AdminPage() {
  redirect('/admin/users');
}
