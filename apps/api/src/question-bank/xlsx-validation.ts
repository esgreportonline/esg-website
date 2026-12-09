import type ExcelJS from "exceljs";

interface RangedValidations {
  add(range: string, validation: ExcelJS.DataValidation): void;
}

export function addColumnValidation(
  sheet: ExcelJS.Worksheet,
  column: number,
  lastRow: number,
  validation: ExcelJS.DataValidation,
): void {
  const { letter } = sheet.getColumn(column);
  const { dataValidations } = sheet as unknown as { dataValidations: RangedValidations };
  dataValidations.add(`${letter}2:${letter}${lastRow}`, validation);
}
