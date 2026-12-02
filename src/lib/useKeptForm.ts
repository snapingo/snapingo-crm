"use client";

import { startTransition, type FormEvent } from "react";

/**
 * Submits a form to a useActionState action without `<form action>`. React
 * resets a form after every action it runs that way, so a validation error
 * would empty every box the person had just filled in.
 *
 * Usage: <form onSubmit={keepOnSubmit(formAction)}>
 */
export function keepOnSubmit(dispatch: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(event.currentTarget, submitter);
    startTransition(() => dispatch(data));
  };
}
