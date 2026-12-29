import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { heightAt, rng, PATH } from '../world/terrain'
import { live } from '../store'

const FURS = [
  { fur: '#d79a67', belly: '#fffaf4', stripe: '#9d633d', eye: '#7f9da2' }, // ginger
  { fur: '#bfc9cf', belly: '#fffaf4', stripe: '#7c8790', eye: '#9fc5aa' }, // silver
  { fur: '#b5a28f', belly: '#fffaf4', stripe: '#806e61', eye: '#7f9da2' }, // caramel
  { fur: '#f1eee7', belly: '#ffffff', stripe: '#b9aa9b', eye: '#91b5c4' }, // cream
  { fur: '#9a9a98', belly: '#f7f7f3', stripe: '#656866', eye: '#a7c9ac' }, // grey
  { fur: '#d9b8c8', belly: '#fff7fb', stripe: '#b18499', eye: '#88aaa7' }, // rose
  { fur: '#b6c79a', belly: '#fffaf0', stripe: '#7f9965', eye: '#b3a7d8' }, // sage
  { fur: '#d5b49a', belly: '#fff8ee', stripe: '#9d7d64', eye: '#91aeb6' }, // tabby
]

function Cat({ seed, t0 }) {
  const R = useMemo(() => rng(seed * 47 + 11), [seed])
  const fur = FURS[seed % FURS.length]
  const r = useRef({})
  const ref = (key) => (object) => { r.current[key] = object }

  const st = useMemo(() => {
    const p = PATH.getPointAt(t0)
    const tan = PATH.getTangentAt(t0)
    const side = (seed % 2 ? 1 : -1) * (0.35 + R() * 0.75)
    return {
      x: p.x - tan.z * side, z: p.z + tan.x * side, yaw: R() * Math.PI * 2,
      routeT: t0, side, state: 'walk', timer: 1 + R() * 3,
      from: new THREE.Vector2(), to: new THREE.Vector2(), direction: R() < 0.5 ? -1 : 1,
      headYaw: 0, headPitch: 0, scale: 0.95 + R() * 0.28,
      walking: 1,
    }
  }, [seed, t0, R])

  const chooseRoadGoal = () => {
    const move = 0.012 + R() * 0.035
    let nextT = st.routeT + move * st.direction
    if (nextT > 0.96 || nextT < 0.04) {
      st.direction *= -1
      nextT = st.routeT + move * st.direction
    }
    st.routeT = THREE.MathUtils.clamp(nextT, 0.04, 0.96)

    const p = PATH.getPointAt(st.routeT)
    const tan = PATH.getTangentAt(st.routeT)
    const newSide = THREE.MathUtils.clamp(
      st.side + (R() - 0.5) * 0.9,
      -1.2,
      1.2
    )
    st.side = newSide
    st.to.set(p.x - tan.z * newSide, p.z + tan.x * newSide)
  }

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const t = live.time
    const o = r.current
    if (!o.root) return

    st.timer -= dt
    let legSwing = 0, lift = 0, bodyPitch = 0

    if (st.state === 'walk') {
      if (st.timer <= 0 || Math.hypot(st.to.x - st.x, st.to.y - st.z) < 0.08) {
        chooseRoadGoal()
        st.from.set(st.x, st.z)
        st.timer = 1.2 + R() * 2.8
      }
      const toGoal = st.to.clone().sub(st.from)
      const length = Math.max(0.01, toGoal.length())
      const speed = dt * 0.42
      const progress = Math.min(speed / length, 1)
      st.x += toGoal.x * progress
      st.z += toGoal.y * progress
      const wantYaw = Math.atan2(toGoal.x, toGoal.y)
      const yawDelta = Math.atan2(Math.sin(wantYaw - st.yaw), Math.cos(wantYaw - st.yaw))
      st.yaw += yawDelta * Math.min(1, dt * 5)
      st.walking = THREE.MathUtils.damp(st.walking, 1, 5, dt)
    } else {
      st.walking = THREE.MathUtils.damp(st.walking, 0, 5, dt)
    }

    if (st.timer <= 0.1 && R() < dt * 0.08) {
      st.state = st.state === 'walk' ? 'pause' : 'walk'
      st.timer = st.state === 'pause' ? 0.8 + R() * 1.8 : 1.2 + R() * 2.8
      if (st.state === 'walk') chooseRoadGoal()
    }

    const targetYaw = Math.atan2(
      PATH.getPointAt(Math.min(st.routeT + 0.01 * st.direction, 1)).x - st.x,
      PATH.getPointAt(Math.min(st.routeT + 0.01 * st.direction, 1)).z - st.z
    )
    const yawDelta = Math.atan2(Math.sin(targetYaw - st.yaw), Math.cos(targetYaw - st.yaw))
    if (st.state === 'walk') st.yaw += yawDelta * Math.min(1, dt * 2)

    const breathe = Math.sin(t * 2.2 + seed) * 0.012
    const pace = 5.5 + st.walking * 4
    legSwing = Math.sin(t * pace + seed) * (0.035 + st.walking * 0.55)
    const hopPhase = Math.sin(t * 2.2 + seed * 1.7)
    const isJumping = st.walking > 0.65 && hopPhase > 0.82
    const jump = isJumping ? Math.sin((hopPhase - 0.82) / 0.18 * Math.PI) * 0.12 : 0
    lift = Math.sin(t * pace + seed) * (0.002 + st.walking * 0.018) + jump
    bodyPitch = Math.sin(t * pace * 0.5 + seed) * (0.008 + st.walking * 0.035)
    st.headYaw = THREE.MathUtils.damp(
      st.headYaw,
      Math.sin(t * 0.7 + seed) * 0.08,
      4,
      dt
    )
    st.headPitch = Math.sin(t * 0.45 + seed) * 0.04

    o.root.position.set(st.x, heightAt(st.x, st.z) + lift, st.z)
    o.root.rotation.y = st.yaw
    o.body.scale.set(1, 1 + breathe, 1)
    o.body.rotation.x = bodyPitch
    o.head.rotation.set(st.headPitch, st.headYaw, 0)
    o.tail.rotation.y = Math.sin(t * 1.8 + seed) * 0.24
    o.tail.rotation.z = Math.sin(t * 2.4 + seed) * 0.12
    o.legFL.rotation.x = legSwing
    o.legFR.rotation.x = -legSwing
    o.legBL.rotation.x = -legSwing
    o.legBR.rotation.x = legSwing
  })

  const M = useMemo(() => ({
    fur: new THREE.MeshStandardMaterial({ color: fur.fur, roughness: 0.92 }),
    belly: new THREE.MeshStandardMaterial({ color: fur.belly, roughness: 0.92 }),
    stripe: new THREE.MeshStandardMaterial({ color: fur.stripe, roughness: 0.95 }),
    eye: new THREE.MeshStandardMaterial({ color: fur.eye, roughness: 0.12 }),
    iris: new THREE.MeshStandardMaterial({ color: '#202b32', roughness: 0.08, metalness: 0.05 }),
    pupil: new THREE.MeshStandardMaterial({ color: '#090b0c', roughness: 0.05 }),
    glint: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    nose: new THREE.MeshStandardMaterial({ color: '#ef9aa4', roughness: 0.45 }),
    innerEar: new THREE.MeshStandardMaterial({ color: '#efb3af', roughness: 0.82 }),
  }), [fur])
  const S = (props) => <mesh castShadow {...props}><sphereGeometry args={[1, 16, 12]} /></mesh>

  return (
    <group ref={ref('root')} scale={st.scale}>
      <group ref={ref('body')}>
        <S material={M.fur} position={[0, 0.22, 0]} scale={[0.18, 0.16, 0.27]} />
        <S material={M.belly} position={[0, 0.17, 0.08]} scale={[0.13, 0.11, 0.16]} />
        {[0.09, -0.09].map((x) => (
          <group key={`fl${x}`} ref={ref(x > 0 ? 'legFL' : 'legFR')} position={[x, 0.12, 0.15]}>
            <S material={M.fur} position={[0, -0.07, 0]} scale={[0.045, 0.09, 0.05]} />
            <S material={M.belly} position={[0, -0.13, 0.018]} scale={[0.052, 0.035, 0.065]} />
          </group>
        ))}
        {[0.12, -0.12].map((x) => (
          <group key={`bl${x}`} ref={ref(x > 0 ? 'legBL' : 'legBR')} position={[x, 0.12, -0.13]}>
            <S material={M.fur} position={[0, -0.07, -0.005]} scale={[0.055, 0.09, 0.06]} />
            <S material={M.belly} position={[0, -0.13, 0.012]} scale={[0.062, 0.035, 0.07]} />
          </group>
        ))}
        <group ref={ref('tail')} position={[0, 0.27, -0.24]}>
          <mesh castShadow position={[0, 0.04, -0.13]} rotation={[0.55, 0, 0]}>
            <capsuleGeometry args={[0.045, 0.24, 5, 10]} />
            <primitive object={M.fur} attach="material" />
          </mesh>
        </group>
        <group ref={ref('head')} position={[0, 0.34, 0.21]}>
          {/* broad, fluffy kitten face */}
          <S material={M.fur} scale={[0.19, 0.17, 0.16]} />
          <S material={M.fur} position={[0.065, 0.015, 0.02]} scale={[0.095, 0.13, 0.09]} />
          <S material={M.fur} position={[-0.065, 0.015, 0.02]} scale={[0.095, 0.13, 0.09]} />
          <S material={M.belly} position={[0.075, -0.07, 0.105]} scale={[0.07, 0.075, 0.055]} />
          <S material={M.belly} position={[-0.075, -0.07, 0.105]} scale={[0.07, 0.075, 0.055]} />
          <S material={M.belly} position={[0, -0.09, 0.13]} scale={[0.058, 0.055, 0.04]} />
          {/* small white blaze like the reference */}
          <S material={M.belly} position={[0, 0.045, 0.142]} scale={[0.035, 0.11, 0.018]} />
          {[1, -1].map((side) => (
            <group key={side} position={[side * 0.075, 0.015, 0.135]}>
              <S material={M.iris} scale={[0.052, 0.061, 0.035]} />
              <S material={M.pupil} position={[0, 0, 0.034]} scale={[0.018, 0.047, 0.012]} />
              <S material={M.glint} position={[side * -0.012, 0.025, 0.048]} scale={[0.012, 0.012, 0.006]} />
              <S material={M.glint} position={[side * 0.016, -0.018, 0.044]} scale={[0.006, 0.006, 0.004]} />
            </group>
          ))}
          <S material={M.nose} position={[0, -0.055, 0.165]} scale={[0.024, 0.017, 0.012]} />
          {/* tiny mouth */}
          <mesh position={[0, -0.078, 0.16]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.018, 0.0025, 5, 10, Math.PI]} />
            <primitive object={M.stripe} attach="material" />
          </mesh>
          {[1, -1].map((side) => (
            <group key={`ear${side}`} position={[side * 0.125, 0.12, -0.015]} rotation={[-0.12, 0, side * -0.18]}>
              <mesh castShadow position={[0, 0.035, 0]}>
                <coneGeometry args={[0.075, 0.19, 3]} />
                <primitive object={M.fur} attach="material" />
              </mesh>
              <mesh position={[0, 0.032, 0.026]} rotation={[0.08, 0, 0]} scale={[0.032, 0.09, 0.008]}>
                <coneGeometry args={[1, 1, 3]} />
                <primitive object={M.innerEar} attach="material" />
              </mesh>
            </group>
          ))}
          {/* soft tuft and subtle tabby marks */}
          {[[-0.055, 0.105, 0.13], [0, 0.125, 0.12], [0.055, 0.105, 0.13]].map((p, i) => (
            <S key={`tuft${i}`} material={M.fur} position={p} scale={[0.035, 0.052, 0.025]} />
          ))}
          {[-1, 1].map((side) => (
            <S key={`brow${side}`} material={M.stripe}
              position={[side * 0.11, 0.105, 0.14]} rotation={[0, side * 0.18, side * 0.12]}
              scale={[0.012, 0.068, 0.018]} />
          ))}
        </group>
      </group>
    </group>
  )
}

export default function Cats({ count = 6 }) {
  return Array.from({ length: count }, (_, i) => (
    <Cat key={i} seed={i + 1} t0={0.12 + (i / count) * 0.72} />
  ))
}
