import {useEffect, useRef} from 'react';
import {mountSignup} from '../lib/signup-form.js';

// React wrapper for the shared signup form, so every page renders the same one.
export function SignupForm({offer, submitLabel, variant}) {
  const box = useRef(null);
  useEffect(() => {
    const container = box.current;
    mountSignup(container, {offer, submitLabel, variant});
    return () => container.replaceChildren();
  }, [offer, submitLabel, variant]);
  return <div ref={box} />;
}
