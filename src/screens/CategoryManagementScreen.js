import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  Modal,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import CategoryIcon from '../components/CategoryIcon';
import Button from '../components/Button';
import { GlowBackground, LoadingView, SegmentedControl, EmptyState } from '../components/ui';
import { Radius, Typography, Spacing, Shadows, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { getCategories, saveCategory, updateCategory, deleteCategory } from '../storage/storageService';

// Icon options for categories
const ICONS = [
  'food', 'coffee', 'cart', 'shopping', 'cash', 'credit-card', 'car', 'gas-station',
  'home', 'lightbulb-outline', 'water', 'wifi', 'phone', 'medical-bag', 'pill',
  'school', 'briefcase', 'gift-outline', 'book', 'music', 'movie', 'gamepad-variant',
  'dumbbell', 'airplane', 'bus', 'train', 'wallet', 'cash-multiple', 'chart-line',
  'paw', 'baby-carriage', 'tshirt-crew', 'hanger', 'heart', 'hand-heart', 'tools',
  'cellphone', 'laptop', 'bank', 'piggy-bank', 'shield-check', 'dots-horizontal',
];

// Color options for categories
const COLORS = [
  '#00E5FF', '#3D8BFF', '#7C4DFF', '#8B5CF6', '#B14DFF', '#FF3CAC',
  '#FF4D7E', '#F44336', '#FF6B3D', '#FF9800', '#FFB547', '#FFEB3B',
  '#B7FF3D', '#1EE8A0', '#4CAF50', '#009688', '#00BCD4', '#607D8B',
];

const CategoryManagementScreen = ({ navigation }) => {
  const { Colors, Gradients } = useTheme();
  const styles = useStyles(createStyles);
  const [isLoading, setIsLoading] = useState(true);
  const [categories, setCategories] = useState([]);
  const [categoryType, setCategoryType] = useState('expense');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [categoryName, setCategoryName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState(ICONS[0]);
  const [selectedColor, setSelectedColor] = useState(COLORS[0]);

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    setIsLoading(true);

    try {
      const allCategories = await getCategories();
      setCategories(allCategories);
    } catch (error) {
      console.error('Error loading categories:', error);
      Alert.alert('Error', 'Failed to load categories');
    } finally {
      setIsLoading(false);
    }
  };

  const filteredCategories = categories
    .filter(category => category.type === categoryType)
    .sort((a, b) => {
      // If either category is "Other", it should go last
      if (a.name === 'Other' && b.name !== 'Other') return 1;
      if (b.name === 'Other' && a.name !== 'Other') return -1;
      // Otherwise sort alphabetically
      return a.name.localeCompare(b.name);
    });

  const openAddModal = () => {
    setEditingCategory(null);
    setCategoryName('');
    setSelectedIcon(ICONS[0]);
    setSelectedColor(COLORS[0]);
    setModalVisible(true);
  };

  const openEditModal = (category) => {
    setEditingCategory(category);
    setCategoryName(category.name);
    setSelectedIcon(category.icon);
    setSelectedColor(category.color);
    setModalVisible(true);
  };

  const handleSaveCategory = async () => {
    if (!categoryName.trim()) {
      Alert.alert('Error', 'Category name is required');
      return;
    }

    try {
      if (editingCategory) {
        // Update existing category (also refreshes transactions that use it)
        const updatedCategory = {
          ...editingCategory,
          name: categoryName.trim(),
          icon: selectedIcon,
          color: selectedColor,
        };

        await updateCategory(updatedCategory);

        // Update local state
        setCategories(prevCategories =>
          prevCategories.map(c =>
            c.id === updatedCategory.id ? updatedCategory : c
          )
        );
      } else {
        // Add new category
        const newCategory = {
          name: categoryName.trim(),
          icon: selectedIcon,
          color: selectedColor,
          type: categoryType,
        };

        const savedCategory = await saveCategory(newCategory);

        // Update local state
        setCategories(prevCategories => [...prevCategories, savedCategory]);
      }

      // Close modal
      setModalVisible(false);
    } catch (error) {
      console.error('Error saving category:', error);
      Alert.alert('Error', 'Failed to save category');
    }
  };

  const handleDeleteCategory = (categoryId) => {
    Alert.alert(
      'Delete Category',
      'Are you sure you want to delete this category? Existing transactions keep their category label.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCategory(categoryId);

              // Update local state
              setCategories(prevCategories =>
                prevCategories.filter(c => c.id !== categoryId)
              );
            } catch (error) {
              console.error('Error deleting category:', error);
              Alert.alert('Error', 'Failed to delete category');
            }
          }
        },
      ]
    );
  };

  const renderCategory = ({ item }) => (
    <View style={styles.categoryItem}>
      <View style={[styles.categoryStripe, { backgroundColor: item.color }]} />
      <CategoryIcon
        icon={item.icon}
        color={item.color}
        size="medium"
      />

      <Text style={styles.categoryName} numberOfLines={1}>{item.name}</Text>

      <View style={styles.actionButtons}>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => openEditModal(item)}
        >
          <MaterialCommunityIcons
            name="pencil-outline"
            size={18}
            color={Colors.primary}
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.deleteAction]}
          onPress={() => handleDeleteCategory(item.id)}
        >
          <MaterialCommunityIcons
            name="trash-can-outline"
            size={18}
            color={Colors.expense}
          />
        </TouchableOpacity>
      </View>
    </View>
  );

  if (isLoading) {
    return <LoadingView />;
  }

  return (
    <View style={styles.container}>
      <GlowBackground />
      {/* Type Selector */}
      <View style={styles.typeSelector}>
        <SegmentedControl
          value={categoryType}
          onChange={setCategoryType}
          options={[
            { value: 'expense', label: 'Expense Categories', color: Colors.expense },
            { value: 'income', label: 'Income Categories', color: Colors.income },
          ]}
        />
      </View>

      {/* Categories List */}
      <FlatList
        data={filteredCategories}
        renderItem={renderCategory}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.categoriesList}
        ListEmptyComponent={
          <EmptyState
            icon="shape-outline"
            message={`No ${categoryType} categories found`}
          />
        }
      />

      {/* Add Button */}
      <TouchableOpacity
        style={styles.addButton}
        onPress={openAddModal}
        activeOpacity={0.85}
      >
        <LinearGradient colors={Gradients.primary} style={styles.addButtonInner}>
          <MaterialCommunityIcons name="plus" size={26} color="white" />
        </LinearGradient>
      </TouchableOpacity>

      {/* Add/Edit Category Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalContent}>
            <View style={styles.sheetHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingCategory ? 'Edit Category' : 'Add Category'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={24}
                  color={Colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* Preview */}
              <View style={styles.previewContainer}>
                <CategoryIcon
                  icon={selectedIcon}
                  color={selectedColor}
                  size="large"
                />
                <Text style={styles.previewText}>
                  {categoryName || 'Category Name'}
                </Text>
                <Text style={styles.previewLabel}>
                  {(editingCategory?.type || categoryType) === 'income' ? 'Income' : 'Expense'} category
                </Text>
              </View>

              {/* Category Name Input */}
              <Text style={styles.inputLabel}>Category Name</Text>
              <TextInput
                style={styles.textInput}
                value={categoryName}
                onChangeText={setCategoryName}
                placeholder="Enter category name"
                placeholderTextColor={Colors.textMuted}
                selectionColor={Colors.primary}
              />

              {/* Color Selector */}
              <Text style={styles.inputLabel}>Color</Text>
              <View style={styles.colorsGrid}>
                {COLORS.map(item => (
                  <TouchableOpacity
                    key={item}
                    style={[
                      styles.colorItem,
                      selectedColor === item && styles.selectedColorItem,
                      { backgroundColor: item },
                    ]}
                    onPress={() => setSelectedColor(item)}
                  >
                    {selectedColor === item ? (
                      <MaterialCommunityIcons name="check" size={16} color={Colors.background} />
                    ) : null}
                  </TouchableOpacity>
                ))}
              </View>

              {/* Icon Selector */}
              <Text style={styles.inputLabel}>Icon</Text>
              <View style={styles.iconsGrid}>
                {ICONS.map(item => {
                  const active = selectedIcon === item;
                  return (
                    <TouchableOpacity
                      key={item}
                      style={[
                        styles.iconItem,
                        active && {
                          borderColor: selectedColor,
                          backgroundColor: withAlpha(selectedColor, 0.18),
                        },
                      ]}
                      onPress={() => setSelectedIcon(item)}
                    >
                      <MaterialCommunityIcons
                        name={item}
                        size={22}
                        color={active ? selectedColor : Colors.textSecondary}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Save Button */}
              <Button
                title={editingCategory ? 'Update Category' : 'Save Category'}
                onPress={handleSaveCategory}
                type="primary"
                icon="check"
                style={styles.saveButton}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const createStyles = (Colors, Gradients) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  typeSelector: {
    paddingHorizontal: Spacing.m,
    paddingTop: Spacing.s,
  },
  categoriesList: {
    padding: Spacing.m,
    paddingBottom: 110,
  },
  categoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    paddingLeft: 16,
    marginBottom: 10,
    overflow: 'hidden',
  },
  categoryStripe: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  categoryName: {
    ...Typography.body1,
    fontWeight: '600',
    flex: 1,
    marginLeft: Spacing.m,
    color: Colors.text,
  },
  actionButtons: {
    flexDirection: 'row',
  },
  actionButton: {
    width: 36,
    height: 36,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: Spacing.s,
    backgroundColor: withAlpha(Colors.primary, 0.08),
    borderWidth: 1,
    borderColor: Colors.border,
  },
  deleteAction: {
    backgroundColor: withAlpha(Colors.expense, 0.08),
  },
  addButton: {
    position: 'absolute',
    right: Spacing.l,
    bottom: Spacing.l,
    borderRadius: 20,
    ...Shadows.glow,
  },
  addButtonInner: {
    width: 58,
    height: 58,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.backgroundAlt,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.l,
    maxHeight: '92%',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    marginBottom: Spacing.m,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.s,
  },
  modalTitle: {
    ...Typography.h2,
    color: Colors.text,
  },
  inputLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
    marginBottom: Spacing.s,
    marginTop: Spacing.l,
  },
  textInput: {
    backgroundColor: Colors.card,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.m,
    height: 48,
    ...Typography.body1,
    color: Colors.text,
  },
  colorsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorItem: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedColorItem: {
    borderWidth: 2,
    borderColor: Colors.white,
  },
  iconsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconItem: {
    width: 44,
    height: 44,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  previewContainer: {
    alignItems: 'center',
    paddingVertical: Spacing.m,
    borderRadius: Radius.l,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: Spacing.s,
  },
  previewLabel: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginTop: 2,
  },
  previewText: {
    ...Typography.h4,
    marginTop: Spacing.s,
    color: Colors.text,
  },
  saveButton: {
    marginTop: Spacing.l,
    marginBottom: Spacing.m,
  },
});

export default CategoryManagementScreen;
