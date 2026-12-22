/** The doodles on the landing page: size in line units, where 200 is one day's width. */
export interface Doodle {
  src: string;
  alt: string;
  label: string;
  w: number;
  h: number;
}

const doodle = (name: string, alt: string, label: string, width: number, height: number, w: number): Doodle => ({
  src: `/images/application/daydoodle/doodles/${name}.webp`,
  alt,
  label,
  w,
  h: Math.round((w * height) / width)
});

export const WEEK: Doodle[] = [
  doodle('bike', 'A green bicycle with flowers in its basket', '18', 879, 501, 160),
  doodle('noodles', 'A bowl of noodles', '19', 761, 531, 136),
  doodle('dog', 'A brown dog with a red ball', '20', 880, 473, 160),
  doodle('cake', 'A slice of cake and a cup of coffee', '21', 796, 486, 160),
  doodle('cat', 'A black cat sitting by a window', '22', 880, 545, 164)
];

export const YEAR: Doodle[] = [
  doodle('snowman', 'A snowman in a top hat', 'January', 809, 559, 156),
  doodle('cat', 'A black cat sitting by a window', 'February', 880, 545, 164),
  doodle('rain', 'A yellow umbrella in the rain', 'March', 728, 598, 142),
  doodle('tulips', 'A pot of tulips', 'April', 773, 598, 144),
  doodle('bike', 'A green bicycle with flowers in its basket', 'May', 879, 501, 164),
  doodle('boat', 'A sailing boat', 'June', 873, 563, 160),
  doodle('beach', 'A beach umbrella in the sun', 'July', 849, 644, 152),
  doodle('noodles', 'A bowl of noodles', 'August', 761, 531, 144),
  doodle('kite', 'A child flying a kite', 'September', 880, 601, 160),
  doodle('pumpkin', 'A pumpkin', 'October', 861, 477, 156),
  doodle('camp', 'A tent and a campfire between trees', 'November', 876, 599, 160),
  doodle('tree', 'A Christmas tree with a present', 'December', 764, 626, 144)
];
