import { Document, Schema, model, models } from 'mongoose';

export type UserRole = 'doctor' | 'receptionist';

export interface IUser extends Document {
  username: string;
  displayName?: string;
  passwordHash: string;
  passwordSalt?: string;
  role: UserRole;
  active: boolean;
  sessionVersion?: number;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    username: { type: String, required: true, unique: true, trim: true, lowercase: true },
    displayName: { type: String, trim: true, default: '' },
    passwordHash: { type: String, required: true, select: false },
    passwordSalt: { type: String, select: false },
    role: { type: String, required: true, enum: ['doctor', 'receptionist'] },
    active: { type: Boolean, default: true, required: true },
    sessionVersion: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'users' }
);

UserSchema.index(
  { role: 1 },
  { unique: true, partialFilterExpression: { role: 'doctor' } }
);

export default models.User || model<IUser>('User', UserSchema);
