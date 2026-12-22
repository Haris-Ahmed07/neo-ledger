import React from 'react';
import { Alert } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import TransactionForm from '../components/TransactionForm';
import { updateTransaction } from '../storage/storageService';

const EditTransactionScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { transaction } = route.params;

  const handleSubmit = async (values) => {
    try {
      await updateTransaction({ ...transaction, ...values });

      // Show success message
      Alert.alert(
        'Success',
        'Transaction updated successfully',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (error) {
      console.error('Error updating transaction:', error);
      Alert.alert('Error', 'Failed to update transaction');
    }
  };

  return (
    <TransactionForm
      initial={transaction}
      submitLabel="Update Transaction"
      onSubmit={handleSubmit}
    />
  );
};

export default EditTransactionScreen;
