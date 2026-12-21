import 'server-only'
import { passwordMatches } from './trainer-security'

export function trainerPasswordOk(password: string) {
  return passwordMatches(password, process.env.TRAINER_PASSWORD)
}
