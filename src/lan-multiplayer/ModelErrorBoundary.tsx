/**
 * ModelErrorBoundary.tsx
 * Wrap any 3D model that uses useGLTF / useLoader. If the file is missing or
 * broken, the game shows `fallback` (or nothing) instead of crashing the whole
 * <Canvas>, and the console tells you which file failed.
 *
 *   <ModelErrorBoundary fallback={<SimpleCar />}>
 *     <Suspense fallback={null}>
 *       <MyCarModel url="/models/cars/hypercar.glb" />
 *     </Suspense>
 *   </ModelErrorBoundary>
 */
import { Component, type ReactNode } from "react";

type Props = { children: ReactNode; fallback?: ReactNode; name?: string };
type State = { failed: boolean };

export default class ModelErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn(`[models] ${this.props.name ?? "A 3D model"} failed to load, showing the fallback instead.`, error);
  }

  render() {
    return this.state.failed ? this.props.fallback ?? null : this.props.children;
  }
}
