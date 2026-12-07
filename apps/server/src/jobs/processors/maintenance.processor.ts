import { deleteExpiredAuthRows } from "../../services/maintenance.service";

export const processDeleteExpiredAuth = async () => deleteExpiredAuthRows();
