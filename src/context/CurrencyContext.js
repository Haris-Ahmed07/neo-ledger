import React, { createContext, useState, useContext, useEffect } from 'react';
import { getCurrency, getBudget, setBudget } from '../storage/storageService';
import { DEFAULT_CURRENCY } from '../constants/currencies';

const CurrencyContext = createContext();

export const CurrencyProvider = ({ children }) => {
  const [selectedCurrency, setSelectedCurrency] = useState(DEFAULT_CURRENCY);
  const [monthlyBudget, setMonthlyBudget] = useState(0);

  useEffect(() => {
    loadSettings();
  }, []);

  // Also called after a backup is imported
  const loadSettings = async () => {
    const [currency, budget] = await Promise.all([getCurrency(), getBudget()]);
    setSelectedCurrency(currency);
    setMonthlyBudget(budget);
  };

  const updateCurrency = (currencyCode) => {
    setSelectedCurrency(currencyCode);
  };

  const updateBudget = async (amount) => {
    await setBudget(amount);
    setMonthlyBudget(amount);
  };

  return (
    <CurrencyContext.Provider
      value={{ selectedCurrency, updateCurrency, monthlyBudget, updateBudget, reloadSettings: loadSettings }}
    >
      {children}
    </CurrencyContext.Provider>
  );
};

export const useCurrency = () => {
  const context = useContext(CurrencyContext);
  if (!context) {
    throw new Error('useCurrency must be used within a CurrencyProvider');
  }
  return context;
};
