import { Ball, Box, Cyl, RBox, type V3 } from '../toon/toon';

const LINE = 0.012;

/** Mâm cơm nhỏ: bát cơm, đĩa thức ăn và bát canh. */
export function RiceMeal({ p }: { p: V3 }) {
  return (
    <group position={p}>
      <Cyl a={[0.1, 0.055, 0.075]} p={[0, 0.038, 0]} c="#ffffff" o={LINE} />
      <Ball a={0.088} p={[0, 0.072, 0]} s={[1, 0.5, 1]} c="#fffdf5" cast={false} />
      <Cyl a={[0.15, 0.1, 0.03]} p={[-0.27, 0.015, 0.06]} c="#bde0fe" o={LINE} />
      <Ball a={0.055} p={[-0.31, 0.04, 0.04]} s={[1, 0.6, 1]} c="#b5651d" cast={false} />
      <Ball a={0.05} p={[-0.23, 0.04, 0.09]} s={[1, 0.6, 1]} c="#d9822b" cast={false} />
      <Ball a={0.035} p={[-0.25, 0.045, 0.02]} s={[1.3, 0.5, 1]} c="#6ab04c" cast={false} />
      <Cyl a={[0.11, 0.07, 0.07]} p={[0.27, 0.035, 0.08]} c="#ffffff" o={LINE} />
      <Cyl a={[0.098, 0.098, 0.008]} p={[0.27, 0.068, 0.08]} c="#a3c46c" />
    </group>
  );
}

/** Hộp cơm mở nắp: một ngăn cơm, một ngăn thức ăn. */
export function LunchBox({ p, c = '#3d9bff', ry = 0 }: { p: V3; c?: string; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <RBox a={[0.34, 0.08, 0.22, 0.02]} p={[0, 0.04, 0]} c={c} o={LINE} />
      <Box a={[0.15, 0.02, 0.18]} p={[-0.08, 0.078, 0]} c="#fffdf5" cast={false} />
      <Box a={[0.13, 0.02, 0.18]} p={[0.085, 0.076, 0]} c="#8a4b20" cast={false} />
      <Ball a={0.03} p={[0.06, 0.088, 0.04]} s={[1, 0.5, 1]} c="#6ab04c" cast={false} />
      <Ball a={0.034} p={[0.1, 0.088, -0.03]} s={[1, 0.5, 1]} c="#ffd166" cast={false} />
    </group>
  );
}
