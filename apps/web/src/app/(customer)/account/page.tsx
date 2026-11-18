import { redirect } from 'next/navigation';

/** `/account` lands on My bookings (spec 5.6). */
export default function AccountPage() {
  redirect('/account/bookings');
}
