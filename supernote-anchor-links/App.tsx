/**
 * Plugin view — every pop-up and the spotlight, by
 * pickerBridge's mode.
 * @format
 */

import React, {useState, useEffect} from 'react';
import {Dimensions, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {getPickerState, setPickerListener, reassertPenBlock, dismissMessage, dismissHighlight, chooseOperation, HighlightRect} from './src/logic/pickerBridge';

const TITLE = 'Anchor Links';

// REQ-510: the spotlight dims everything but the anchor's window. A View
// can't have a cutout, so the screen is cut into a grid along the windows'
// edges and every cell outside them is dimmed.
function computeSpotlightBands(rects: HighlightRect[], winW: number, winH: number): HighlightRect[] {
  const xs = Array.from(new Set([0, winW, ...rects.map(r => r.left), ...rects.map(r => r.left + r.width)])).sort((a, b) => a - b);
  const ys = Array.from(new Set([0, winH, ...rects.map(r => r.top), ...rects.map(r => r.top + r.height)])).sort((a, b) => a - b);
  const bands: HighlightRect[] = [];
  for (let i = 0; i < ys.length - 1; i++) {
    for (let j = 0; j < xs.length - 1; j++) {
      const left = xs[j], right = xs[j + 1];
      const top = ys[i], bottom = ys[i + 1];
      const cx = (left + right) / 2, cy = (top + bottom) / 2;
      const insideAny = rects.some(r => cx >= r.left && cx <= r.left + r.width && cy >= r.top && cy <= r.top + r.height);
      if (!insideAny) bands.push({left, top, width: right - left, height: bottom - top});
    }
  }
  return bands;
}

// B-078: every pop-up you tap gets its own root `key` (so it's a fresh view
// and onLayout fires — React would otherwise reuse the busy view's root) and
// re-asserts the host's pen block once laid out (pickerBridge.ts).
export default function App(): React.JSX.Element | null {
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    setPickerListener(() => forceUpdate(n => n + 1));
    return () => setPickerListener(null);
  }, []);

  const {mode, message, highlightRects, choices} = getPickerState();

  if (mode === 'idle') return null;

  if (mode === 'highlight') {
    const {width: winW, height: winH} = Dimensions.get('window');
    const bands = computeSpotlightBands(highlightRects, winW, winH);
    return (
      <TouchableOpacity
        key="highlight"
        onLayout={() => reassertPenBlock('highlight')}
        style={styles.highlightBackdrop}
        activeOpacity={1}
        onPress={() => dismissHighlight()}>
        {bands.map((b, i) => (
          <View key={i} style={[styles.spotlightDim, b]} />
        ))}
      </TouchableOpacity>
    );
  }

  if (mode === 'busy') {
    // REQ-610: `message` holds progress text, if any (updateBusyText).
    return (
      <View style={styles.backdrop}>
        <View style={styles.busyCard}>
          <Text style={styles.title}>{TITLE}</Text>
          <Text style={styles.sub}>{message || 'Working…'}</Text>
        </View>
      </View>
    );
  }

  if (mode === 'notice') {
    // REQ-620: no button — index.ts's showBusyNotice dismisses it.
    return (
      <View style={styles.backdrop}>
        <View style={styles.busyCard}>
          <Text style={styles.title}>{TITLE}</Text>
          <Text style={styles.sub}>{message}</Text>
        </View>
      </View>
    );
  }

  if (mode === 'message') {
    return (
      <View key="message" style={styles.backdrop} onLayout={() => reassertPenBlock('message')}>
        <View style={styles.card}>
          <Text style={styles.title}>{TITLE}</Text>
          <Text style={styles.messageText}>{message}</Text>
          <TouchableOpacity style={styles.cancelBtn} onPress={() => dismissMessage()}>
            <Text style={styles.cancelText}>OK</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // REQ-030–050: the Anchor button's choice.
  if (mode === 'choice') {
    return (
      <View key="choice" style={styles.backdrop} onLayout={() => reassertPenBlock('choice')}>
        <View style={styles.card}>
          <Text style={styles.title}>Anchor</Text>
          {choices.map(c => (
            <TouchableOpacity key={c.label} style={styles.confirmBtn} onPress={() => chooseOperation(c.op)}>
              <Text style={styles.confirmText}>{c.label}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.cancelBtn} onPress={() => chooseOperation(null)}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  highlightBackdrop: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  spotlightDim: {
    position: 'absolute',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  card: {
    width: 320,
    maxHeight: 480,
    paddingHorizontal: 24,
    paddingVertical: 18,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#000000',
    backgroundColor: '#ffffff',
    alignItems: 'stretch',
    gap: 12,
  },
  busyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#000000',
    backgroundColor: '#ffffff',
  },
  title: {fontSize: 18, fontWeight: '700', color: '#000000', textAlign: 'center'},
  sub: {marginLeft: 10, fontSize: 15, color: '#000000'},
  messageText: {fontSize: 15, color: '#000000', textAlign: 'center'},
  cancelBtn: {
    borderWidth: 1,
    borderColor: '#000000',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  cancelText: {fontSize: 15, color: '#000000'},
  confirmBtn: {
    borderWidth: 1,
    borderColor: '#000000',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#000000',
  },
  confirmText: {fontSize: 15, color: '#ffffff', fontWeight: '700'},
});
