import React, { useState } from 'react';
import { Pressable } from 'react-native';

export default function TouchableScale({
  children,
  onPress,
  style,
  scaleTo = 0.97,
  activeOpacity = 0.82,
  onLongPress,
  disabled = false,
  accessibilityLabel,
  allowNestedControls = false,
}) {
  const [hovered, setHovered] = useState(false);

  const handleKeyDown = (event) => {
    if (!allowNestedControls || disabled || event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onPress?.(event);
    }
  };

  return (
    <Pressable
      accessibilityRole={allowNestedControls ? undefined : 'button'}
      accessibilityLabel={accessibilityLabel}
      tabIndex={allowNestedControls && !disabled ? 0 : undefined}
      onKeyDown={handleKeyDown}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed, focused }) => [
        style,
        {
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.45 : pressed ? activeOpacity : 1,
          transform: [{ scale: pressed ? scaleTo : 1 }, { translateY: hovered && !pressed ? -1 : 0 }],
          transitionDuration: '150ms',
          transitionProperty: 'transform, opacity, background-color, border-color, box-shadow',
          outlineStyle: focused ? 'solid' : 'none',
          outlineColor: focused ? '#B96243' : 'transparent',
          outlineWidth: focused ? 2 : 0,
          outlineOffset: focused ? 2 : 0,
        },
      ]}
    >
      {children}
    </Pressable>
  );
}
