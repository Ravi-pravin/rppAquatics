import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

export const USER_ROLES = Object.freeze(['customer', 'admin']);
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_BYTES = 72;

const SALT_ROUNDS = 12;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name must be at most 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [254, 'Email must be at most 254 characters'],
      match: [EMAIL_PATTERN, 'Email must be a valid email address'],
    },
    password: {
      type: String,
      required: [
        function isPasswordRequired() {
          return !this.googleId;
        },
        'Password is required',
      ],
      minlength: [
        PASSWORD_MIN_LENGTH,
        `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
      ],
      select: false,
      validate: {
        validator: (value) =>
          value == null || Buffer.byteLength(String(value), 'utf8') <= PASSWORD_MAX_BYTES,
        message: `Password must be at most ${PASSWORD_MAX_BYTES} bytes`,
      },
    },
    googleId: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
      select: false,
    },
    avatarUrl: {
      type: String,
      trim: true,
      maxlength: [500, 'Avatar URL must be at most 500 characters'],
      default: '',
    },
    role: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: 'Role must be either customer or admin',
      },
      default: 'customer',
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [30, 'Phone number must be at most 30 characters'],
      default: '',
    },
    alternateContact: {
      type: String,
      trim: true,
      maxlength: [120, 'Alternate contact must be at most 120 characters'],
      default: '',
    },
    address: {
      addressLine1: {
        type: String,
        trim: true,
        maxlength: [200, 'Address line 1 must be at most 200 characters'],
        default: '',
      },
      addressLine2: {
        type: String,
        trim: true,
        maxlength: [200, 'Address line 2 must be at most 200 characters'],
        default: '',
      },
      city: {
        type: String,
        trim: true,
        maxlength: [100, 'City must be at most 100 characters'],
        default: '',
      },
      state: {
        type: String,
        trim: true,
        maxlength: [100, 'State must be at most 100 characters'],
        default: '',
      },
      postalCode: {
        type: String,
        trim: true,
        maxlength: [20, 'Postal code must be at most 20 characters'],
        default: '',
      },
      countryCode: {
        type: String,
        trim: true,
        uppercase: true,
        maxlength: [2, 'Country code must be 2 letters'],
        default: 'IN',
      },
    },
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password') || !this.password || this.$locals?.passwordAlreadyHashed) {
    return;
  }

  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
});

userSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    isActive: this.isActive,
    avatarUrl: this.avatarUrl || '',
    phone: this.phone || '',
    alternateContact: this.alternateContact || '',
    address: {
      addressLine1: this.address?.addressLine1 || '',
      addressLine2: this.address?.addressLine2 || '',
      city: this.address?.city || '',
      state: this.address?.state || '',
      postalCode: this.address?.postalCode || '',
      countryCode: this.address?.countryCode || 'IN',
    },
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

userSchema.set('toJSON', {
  transform: (_document, returnedObject) => {
    returnedObject.id = returnedObject._id?.toString();
    delete returnedObject._id;
    delete returnedObject.password;
    delete returnedObject.googleId;
    delete returnedObject.__v;
    return returnedObject;
  },
});

const User = mongoose.model('User', userSchema);

export default User;
