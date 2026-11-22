'use client';

import { startTransition, type FormEvent } from 'react';

/**
 * Submit a form to a `useActionState` action without React 19's automatic
 * form reset, so a failed save keeps what the user typed. The clicked
 * button's name/value is included, like a normal submit.
 *
 * Usage: <form onSubmit={keepValuesOnSubmit(action)}>
 */
export function keepValuesOnSubmit(action: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(event.currentTarget, submitter);
    startTransition(() => action(formData));
  };
}
