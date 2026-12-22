import React from 'react';
import { Alert } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import TransactionForm from '../components/TransactionForm';
import { saveTransaction } from '../storage/storageService';
import { checkBudgetAlerts } from '../services/alerts';

const AddTransactionScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  // Set by "Repeat" on a transaction; templateKey remounts the form with the new values
  const template = route.params?.template;

  const handleSubmit = async (values) => {
    try {
      const saved = await saveTransaction(values);
      const warnings = await checkBudgetAlerts(saved);
      navigation.setParams({ template: undefined, templateKey: undefined });

      // Show success message
      Alert.alert(
        warnings.length ? warnings[0].title : 'Success',
        warnings.length ? `Transaction saved. ${warnings.map(w => w.body).join('\n')}` : 'Transaction saved successfully',
        [{ text: 'OK', onPress: () => navigation.navigate('DashboardTab') }]
      );
      return { reset: true };
    } catch (error) {
      console.error('Error saving transaction:', error);
      Alert.alert('Error', 'Failed to save transaction');
      return { reset: false };
    }
  };

  return (
    <TransactionForm
      key={route.params?.templateKey || 'new'}
      initial={template || { type: route.params?.type || 'expense' }}
      submitLabel="Save Transaction"
      onSubmit={handleSubmit}
      showQuickAdd
      onManageCategories={() => navigation.navigate('CategoryManagement')}
    />
  );
};

export default AddTransactionScreen;
