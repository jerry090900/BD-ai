/**
 * Places the read-aloud controller according to the person's chosen style.
 *
 * One host is rendered in each spot the pill can occupy:
 * - `top` (below the chat header) for the top-bar style,
 * - `bottom` (just above the composer) for the default bottom pill,
 * - `overlay` (over the whole chat) for the draggable floating pill.
 *
 * `button-only` renders no bar at all: the speaker button on the message toggles playback.
 * Only one host ever matches the current style, so the pill never appears twice.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, PanResponder, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import { TtsPlayerBar } from './TtsPlayerBar';
import { useTtsPlayerStore } from '../stores/ttsPlayerStore';
import { getTtsPreferences, saveTtsPreferences } from '../services/ttsPreferences';
import { SPACING } from '../constants';
import { useTheme } from '../theme';
import { clampPosition, type Bounds } from '../utils/ttsControllerPosition';

export type TtsHostPlacement = 'top' | 'bottom' | 'overlay';

const FloatingTtsPill: React.FC = () => {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const positionRef = useRef(getTtsPreferences().floatingPosition ?? { x: 12, y: insets.top + 72 });
  const sizeRef = useRef({ width: 0, height: 0 });
  const startRef = useRef(positionRef.current);
  const animated = useRef(new Animated.ValueXY(positionRef.current)).current;

  const bounds: Bounds = useMemo(
    () => ({
      minX: 0,
      minY: insets.top + SPACING.xs,
      maxX: width,
      maxY: height - insets.bottom,
    }),
    [width, height, insets.top, insets.bottom],
  );

  // Orientation change or keyboard resize: pull the pill back inside the new bounds.
  useEffect(() => {
    if (sizeRef.current.width === 0) return;
    const next = clampPosition(positionRef.current, sizeRef.current, bounds);
    positionRef.current = next;
    animated.setValue(next);
  }, [bounds, animated]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // Only a real drag moves the pill; a tap still reaches the buttons inside it.
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dx) > 8 || Math.abs(gesture.dy) > 8,
        onPanResponderGrant: () => {
          startRef.current = positionRef.current;
        },
        onPanResponderMove: (_event, gesture) => {
          const next = clampPosition(
            { x: startRef.current.x + gesture.dx, y: startRef.current.y + gesture.dy },
            sizeRef.current,
            bounds,
          );
          positionRef.current = next;
          animated.setValue(next);
        },
        onPanResponderRelease: () => {
          saveTtsPreferences({ floatingPosition: positionRef.current }).catch(() => undefined);
        },
      }),
    [animated, bounds],
  );

  return (
    // box-none on the overlay AND the pill wrapper: only the pill's own controls (and its
    // background, through bubbling) take touches. The empty margins around it stay
    // transparent to the chat and tables underneath.
    <View pointerEvents="box-none" style={styles.overlay}>
      <Animated.View
        testID="tts-controller-floating"
        pointerEvents="box-none"
        style={[styles.floating, { transform: animated.getTranslateTransform() }]}
        onLayout={event => {
          sizeRef.current = event.nativeEvent.layout;
          animated.setValue(clampPosition(positionRef.current, sizeRef.current, bounds));
        }}
        {...panResponder.panHandlers}
      >
        <View style={[styles.grip, { backgroundColor: colors.surface, borderColor: colors.borderLight }]}>
          <Icon name="move" size={12} color={colors.textMuted} />
        </View>
        <TtsPlayerBar />
      </Animated.View>
    </View>
  );
};

export const TtsControllerHost: React.FC<{ placement: TtsHostPlacement }> = ({ placement }) => {
  const controllerStyle = useTtsPlayerStore(state => state.controllerStyle);
  const visible = useTtsPlayerStore(state => state.visible);
  if (controllerStyle === 'button-only') return null;
  if (controllerStyle === 'floating') {
    // Unmount the whole floating widget on close: the grip handle must not outlive the pill.
    return placement === 'overlay' && visible ? <FloatingTtsPill /> : null;
  }
  if (controllerStyle === 'top-bar') {
    return placement === 'top' ? <TtsPlayerBar /> : null;
  }
  return placement === 'bottom' ? <TtsPlayerBar /> : null;
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
  },
  floating: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 320,
    maxWidth: '100%',
  },
  grip: {
    position: 'absolute',
    top: -10,
    left: 16,
    zIndex: 1,
    width: 28,
    height: 20,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
