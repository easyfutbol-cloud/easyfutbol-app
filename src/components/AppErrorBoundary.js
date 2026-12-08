// Si una pantalla falla al pintarse, en vez de cerrarse la app se muestra un
// aviso con "Volver al inicio" y el error se envía al panel de admin.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { reportError } from '../services/errorReporter';

export default class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
    this.reset = this.reset.bind(this);
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    reportError(error, { isFatal: true });
  }

  reset() {
    this.setState({ hasError: false });
    this.props.onReset?.();
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <View style={styles.root} accessibilityRole="alert">
        <Text style={styles.title}>Algo ha fallado</Text>
        <Text style={styles.body}>
          Ya nos ha llegado el aviso y lo vamos a revisar. Puedes volver al inicio y seguir usando la app.
        </Text>
        <Pressable
          onPress={this.reset}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Volver al inicio"
        >
          <Text style={styles.buttonText}>Volver al inicio</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', padding: 32 },
  title: { color: '#fff', fontSize: 22, fontWeight: '800', marginBottom: 12, textAlign: 'center' },
  body: { color: '#bbb', fontSize: 15, lineHeight: 21, textAlign: 'center', marginBottom: 28 },
  button: { backgroundColor: '#FF5A00', borderRadius: 999, paddingHorizontal: 28, paddingVertical: 14, minHeight: 48, justifyContent: 'center' },
  pressed: { opacity: 0.85 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
