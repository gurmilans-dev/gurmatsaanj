import { useEffect, useRef, useState } from 'react';
import { createProjectorWindowController, initialProjectorWindowState } from '../services/projectorWindow';

export default function useProjectorWindow() {
  const [state, setState] = useState(initialProjectorWindowState);
  const controller = useRef(null);
  if (!controller.current) controller.current = createProjectorWindowController(window, setState);
  useEffect(() => () => controller.current.dispose(), []);
  return { state, ...controller.current };
}
