import { matchingProjects } from './searchLogic';

const projects = [{ name: 'Test' }, { name: 'Tax returns 2026' }, { name: 'Holiday plans' }];

describe('search finds projects by name', () => {
  it('matches every word, ignoring case', () => {
    expect(matchingProjects(projects, 'tax 2026')).toEqual([{ name: 'Tax returns 2026' }]);
    expect(matchingProjects(projects, 'TE')).toEqual([{ name: 'Test' }]);
  });
  it('needs two letters or more', () => {
    expect(matchingProjects(projects, 't')).toEqual([]);
    expect(matchingProjects(projects, '   ')).toEqual([]);
  });
});
