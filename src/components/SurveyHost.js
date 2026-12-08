import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';

// Textos de cada encuesta. Los ids de las opciones deben coincidir con los del
// backend (easyfutbol-backend/src/services/surveyRules.js).
const SURVEYS = {
  comunidad_vll_2026: {
    title: 'Queremos conocerte un poco mejor ⚽',
    intro: 'Dos preguntas rápidas y anónimas sobre ti como aficionado. Nos ayudan a entender mejor a la comunidad.',
    questions: [
      {
        id: 'aficion',
        label: '¿Eres de algún equipo?',
        // Los ids son los de la primera versión de la encuesta (nunca se llegó a abrir):
        // se mantienen para que app y servidor sigan siendo compatibles.
        options: [
          { id: 'socio', label: 'Del Real Valladolid, y soy socio o abonado' },
          { id: 'aficionado', label: 'Del Real Valladolid, sin abono' },
          { id: 'de_lejos', label: 'De otro equipo' },
          { id: 'no', label: 'De ninguno en especial' },
        ],
      },
      {
        id: 'estadio',
        label: '¿Cuántas veces has ido a ver fútbol al estadio esta temporada?',
        options: [
          { id: 'ninguna', label: 'Ninguna' },
          { id: '1_2', label: '1 o 2' },
          { id: '3_5', label: 'De 3 a 5' },
          { id: '6_mas', label: '6 o más' },
        ],
      },
    ],
  },
};

const THANKS_MS = 1600;

// Se monta en la portada. `onSettled` avisa cuando ya no va a mostrar nada (o
// se ha cerrado), para que los popups del admin esperen su turno.
export default function SurveyHost({ enabled, onSettled }) {
  const [surveyKey, setSurveyKey] = useState(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [status, setStatus] = useState('asking'); // asking | sending | thanks
  const checkedRef = useRef(false);
  const settledRef = useRef(false);
  const timerRef = useRef(null);

  const settle = useCallback(() => {
    if (settledRef.current) return;
    settledRef.current = true;
    onSettled?.();
  }, [onSettled]);

  useEffect(() => {
    if (!enabled || checkedRef.current) return;
    checkedRef.current = true;
    api.get('/surveys/active')
      .then((res) => {
        const key = res.data?.survey?.key;
        // Una encuesta que esta versión de la app no conoce no se enseña.
        if (key && SURVEYS[key]) setSurveyKey(key);
        else settle();
      })
      .catch(() => settle());
  }, [enabled, settle]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const finish = useCallback(() => {
    setSurveyKey(null);
    settle();
  }, [settle]);

  const dismiss = useCallback(() => {
    if (!surveyKey || status === 'sending') return;
    if (status !== 'thanks') api.post(`/surveys/${surveyKey}/dismiss`).catch(() => {});
    clearTimeout(timerRef.current);
    finish();
  }, [surveyKey, status, finish]);

  const choose = useCallback((question, optionId) => {
    const next = { ...answers, [question.id]: optionId };
    setAnswers(next);
    const survey = SURVEYS[surveyKey];
    if (step < survey.questions.length - 1) {
      setStep(step + 1);
      return;
    }
    setStatus('sending');
    api.post(`/surveys/${surveyKey}/answer`, next)
      .catch(() => {})
      .finally(() => {
        setStatus('thanks');
        timerRef.current = setTimeout(finish, THANKS_MS);
      });
  }, [answers, step, surveyKey, finish]);

  if (!surveyKey) return null;
  const survey = SURVEYS[surveyKey];
  const question = survey.questions[step];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          {status !== 'thanks' ? (
            <TouchableOpacity style={styles.closeButton} onPress={dismiss} accessibilityRole="button" accessibilityLabel="Cerrar">
              <Ionicons name="close" size={18} color="#fff" />
            </TouchableOpacity>
          ) : null}

          {status === 'thanks' ? (
            <View style={styles.thanks}>
              <Ionicons name="checkmark-circle" size={44} color="#ff5a00" />
              <Text style={styles.thanksText}>¡Gracias por responder!</Text>
            </View>
          ) : (
            <View>
              {step === 0 ? (
                <>
                  <Text style={styles.title}>{survey.title}</Text>
                  <Text style={styles.text}>{survey.intro}</Text>
                </>
              ) : null}

              <Text style={styles.progress}>{step + 1} de {survey.questions.length}</Text>
              <Text style={styles.question}>{question.label}</Text>

              {question.options.map((option) => (
                <TouchableOpacity
                  key={option.id}
                  style={[styles.option, answers[question.id] === option.id && styles.optionSelected]}
                  onPress={() => choose(question, option.id)}
                  disabled={status === 'sending'}
                  accessibilityRole="button"
                >
                  <Text style={styles.optionText}>{option.label}</Text>
                </TouchableOpacity>
              ))}

              {status === 'sending' ? <ActivityIndicator color="#ff5a00" style={{ marginTop: 12 }} /> : null}
              {step > 0 && status === 'asking' ? (
                <TouchableOpacity style={styles.secondaryButton} onPress={() => setStep(step - 1)}>
                  <Text style={styles.secondaryButtonText}>Atrás</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.78)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  card: { width: '100%', maxWidth: 420, backgroundColor: '#141414', borderRadius: 24, borderWidth: 1, borderColor: '#262626', padding: 22 },
  closeButton: { position: 'absolute', top: 10, right: 10, zIndex: 2, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#fff', fontSize: 21, fontWeight: '900', paddingRight: 28 },
  text: { color: '#bdbdbd', fontSize: 14, lineHeight: 21, marginTop: 10 },
  progress: { color: '#ff5a00', fontSize: 12, fontWeight: '800', marginTop: 20, textTransform: 'uppercase' },
  question: { color: '#fff', fontSize: 16, fontWeight: '800', lineHeight: 22, marginTop: 6, marginBottom: 6, paddingRight: 28 },
  option: { marginTop: 8, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: '#2e2e2e', backgroundColor: '#1c1c1c', justifyContent: 'center', paddingHorizontal: 16 },
  optionSelected: { borderColor: '#ff5a00', backgroundColor: 'rgba(255,90,0,0.15)' },
  optionText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  secondaryButton: { marginTop: 8, paddingVertical: 10, alignItems: 'center' },
  secondaryButtonText: { color: '#888', fontSize: 13, fontWeight: '700' },
  thanks: { alignItems: 'center', paddingVertical: 18 },
  thanksText: { color: '#fff', fontSize: 18, fontWeight: '900', marginTop: 12, textAlign: 'center' },
});
