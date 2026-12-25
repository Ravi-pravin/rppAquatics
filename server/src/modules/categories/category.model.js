import mongoose from 'mongoose';

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      minlength: [2, 'Category name must be at least 2 characters'],
      maxlength: [100, 'Category name must be at most 100 characters'],
    },
    slug: {
      type: String,
      required: [true, 'Category slug is required'],
      trim: true,
      lowercase: true,
      minlength: [2, 'Category slug must be at least 2 characters'],
      maxlength: [120, 'Category slug must be at most 120 characters'],
      match: [slugPattern, 'Category slug must contain only lowercase letters, numbers, and hyphens'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Category description must be at most 1000 characters'],
      default: '',
    },
    image: {
      url: {
        type: String,
        trim: true,
        maxlength: [2048, 'Category image URL must be at most 2048 characters'],
        default: '',
      },
      altText: {
        type: String,
        trim: true,
        maxlength: [120, 'Category image alt text must be at most 120 characters'],
        default: '',
      },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

categorySchema.index({ slug: 1 }, { unique: true });
categorySchema.index({ isActive: 1, createdAt: -1 });
categorySchema.index({ name: 1 });

categorySchema.methods.toPublicObject = function toPublicObject() {
  return {
    id: this._id.toString(),
    name: this.name,
    slug: this.slug,
    description: this.description || '',
    image:
      this.image?.url
        ? {
            url: this.image.url,
            altText: this.image.altText || '',
          }
        : null,
    isActive: this.isActive,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

categorySchema.set('toJSON', {
  virtuals: false,
  transform: (_document, returnedObject) => {
    returnedObject.id = returnedObject._id?.toString();
    delete returnedObject._id;
    delete returnedObject.__v;
    return returnedObject;
  },
});

const Category = mongoose.model('Category', categorySchema);

export default Category;