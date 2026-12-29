import { useLocalSearchParams, useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { EditBudgetScreen } from '../../../features/budget-edit';

export default function EditBudget() {
  const router = useRouter();
  const navigation = useNavigation();
  const params = useLocalSearchParams<{ budgetId?: string | string[] }>();
  const budgetId = typeof params.budgetId === 'string' ? params.budgetId : '';
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const disablePrevention = usePreventRemove(dirty || busy, ({ repeat }) => {
    if (busy) {
      Alert.alert('Saving budget', 'Please wait for the save result before leaving.');
      return;
    }
    Alert.alert('Discard budget edits?', 'Your unsaved edits will be discarded.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard edits',
        style: 'destructive',
        onPress: () => {
          setDirty(false);
          repeat();
        },
      },
    ]);
  });

  function goBack() {
    if ((navigation.getState()?.index ?? 0) > 0) navigation.goBack();
    else router.replace({ pathname: '/budget', params: budgetId ? { budgetId } : {} });
  }

  return (
    <EditBudgetScreen
      key={budgetId}
      budgetId={budgetId}
      onBack={goBack}
      onDirty={() => setDirty(true)}
      onReset={() => setDirty(false)}
      onBusy={setBusy}
      onSaved={() => {
        setDirty(false);
        setBusy(false);
        disablePrevention();
        goBack();
      }}
    />
  );
}
