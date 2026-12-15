import { afterEach, describe, expect, it } from 'vitest';
import {
  getJobCategoryFilter,
  getJobResourceFilter,
  getJobSort,
  isJobListRearranged,
  resetJobListView,
  setJobCategory,
  setJobFilter,
  setJobSort,
} from '../useJobResourceFilter.js';

afterEach(() => {
  setJobFilter(null);
  setJobCategory(null);
  setJobSort('priority');
});

describe('Jobs tab filters', () => {
  it('starts with nothing narrowed and the priority order', () => {
    expect.assertions(4);
    expect(getJobResourceFilter()).toBeNull();
    expect(getJobCategoryFilter()).toBeNull();
    expect(getJobSort()).toBe('priority');
    expect(isJobListRearranged()).toBe(false);
  });

  it('clears the category filter when a resource is picked', () => {
    expect.assertions(4);
    setJobCategory('raw');
    expect(getJobCategoryFilter()).toBe('raw');
    setJobFilter('wood');
    expect(getJobResourceFilter()).toBe('wood');
    expect(getJobCategoryFilter()).toBeNull();
    expect(isJobListRearranged()).toBe(true);
  });

  it('clears the resource filter when a category is picked', () => {
    expect.assertions(3);
    setJobFilter('wood');
    setJobCategory('manufactured:2');
    expect(getJobCategoryFilter()).toBe('manufactured:2');
    expect(getJobResourceFilter()).toBeNull();
    expect(isJobListRearranged()).toBe(true);
  });

  it('keeps the other filter when one is cleared', () => {
    expect.assertions(2);
    setJobCategory('boost');
    setJobFilter(null);
    expect(getJobCategoryFilter()).toBe('boost');
    setJobCategory(null);
    expect(getJobCategoryFilter()).toBeNull();
  });

  it('counts a sort other than priority as rearranging the list, and leaves the filters alone', () => {
    expect.assertions(5);
    setJobCategory('raw');
    setJobSort('workers-desc');
    expect(getJobSort()).toBe('workers-desc');
    expect(getJobCategoryFilter()).toBe('raw');
    setJobCategory(null);
    expect(isJobListRearranged()).toBe(true);
    setJobSort('priority');
    expect(getJobSort()).toBe('priority');
    expect(isJobListRearranged()).toBe(false);
  });

  it('resets the resource filter, category filter and sort on leaving the tab', () => {
    expect.assertions(4);
    setJobCategory('raw');
    setJobSort('workers-asc');
    resetJobListView();
    expect(getJobCategoryFilter()).toBeNull();
    expect(getJobSort()).toBe('priority');
    setJobFilter('wood');
    setJobSort('produced-desc');
    resetJobListView();
    expect(getJobResourceFilter()).toBeNull();
    expect(getJobSort()).toBe('priority');
  });
});
