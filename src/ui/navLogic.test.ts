import type { Project } from '../protocol/types';
import { backAction, newConversationProject } from './navLogic';

const p = (id: string) => ({ id, name: id, classification: 'internal' }) as unknown as Project;

describe('backAction', () => {
  it('closes the side menu first, whatever the depth', () => {
    expect(backAction(true, 1)).toBe('close_drawer');
    expect(backAction(true, 3)).toBe('close_drawer');
  });
  it('goes one screen back when there is one', () => {
    expect(backAction(false, 2)).toBe('pop');
  });
  it('leaves the app on the first screen', () => {
    expect(backAction(false, 1)).toBe('exit');
  });
});

describe('newConversationProject', () => {
  it('uses the project open now', () => {
    const a = p('a');
    expect(newConversationProject(a, [p('b'), p('c')])).toBe(a);
  });
  it('uses the only project when there is one', () => {
    const b = p('b');
    expect(newConversationProject(null, [b])).toBe(b);
  });
  it('asks to choose when there are several or none', () => {
    expect(newConversationProject(null, [p('b'), p('c')])).toBeNull();
    expect(newConversationProject(null, [])).toBeNull();
  });
});
