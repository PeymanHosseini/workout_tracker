import { Suspense } from 'react';
import { LoginForm } from '../../components/LoginForm';

export default function LoginPage() {
  // The form reads ?error=link, and Next needs a boundary around anything that reads the query.
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
