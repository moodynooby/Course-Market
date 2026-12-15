import { describe, expect, it } from 'vitest';
import { toCourse } from '../catalog';

describe('toCourse', () => {
  it('maps course directory metadata to the public course shape', () => {
    expect(
      toCourse({
        id: 'Winter2027:CSE101',
        courseCode: 'CSE101',
        name: 'Introduction to Computing',
        subject: 'CSE',
        credits: 3,
        description: null,
        prerequisites: 'CSE100 Foundations',
        antirequisites: 'CSE201 Advanced Computing',
        gerCategories: 'Humanities',
      }),
    ).toEqual({
      id: 'Winter2027:CSE101',
      code: 'CSE101',
      name: 'Introduction to Computing',
      subject: 'CSE',
      credits: 3,
      prerequisites: 'CSE100 Foundations',
      antirequisites: 'CSE201 Advanced Computing',
      gerCategories: 'Humanities',
    });
  });

  it('keeps existing courses without directory metadata valid', () => {
    expect(
      toCourse({
        id: 'Fall2026:CSE101',
        courseCode: 'CSE101',
        name: 'Introduction to Computing',
        subject: 'CSE',
        credits: 3,
        description: null,
        prerequisites: null,
        antirequisites: null,
        gerCategories: null,
      }),
    ).toEqual({
      id: 'Fall2026:CSE101',
      code: 'CSE101',
      name: 'Introduction to Computing',
      subject: 'CSE',
      credits: 3,
    });
  });
});
